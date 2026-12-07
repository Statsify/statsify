/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  DiscordRequestError,
  applicationId,
  clientSecret,
  discordRequest,
  exchangeCode,
  redirectUri,
  refreshTokens,
  revokeToken,
} from "./discord-oauth.ts";
import { CacheLevel } from "@statsify/api-client";
import { Logger } from "@statsify/logger";
import { type Player, RoleConnection, getRoleConnectionMetadata } from "@statsify/schemas";
import type { PlayerService } from "#player";
import type { UserService } from "#user";
import {
  type RESTGetAPICurrentUserResult,
  type RESTPostOAuth2AccessTokenResult,
  Routes,
} from "discord-api-types/v10";
import { config } from "@statsify/config";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { getModelForClass } from "@typegoose/typegoose";

const PUSH_INTERVAL = 3_600_000;
const TOKEN_EXPIRY_MARGIN = 60_000;

const tokenKey = await config("linkedRoles.tokenKey", { required: false });
const key = tokenKey ? Buffer.from(tokenKey, "base64") : undefined;

if (key && key.length !== 32)
  throw new Error("linkedRoles.tokenKey must be a base64 encoded 32 byte key");

const roleConnectionPath = Routes.userApplicationRoleConnection(applicationId!);

export class LinkedRolesService {
  readonly enabled = !!(applicationId && clientSecret && redirectUri && key);

  readonly #logger = new Logger("LinkedRolesService");
  readonly #getPlayerService: () => PlayerService;
  readonly #getUserService: () => UserService;
  readonly #roleConnectionModel = getModelForClass(RoleConnection);

  constructor(getPlayerService: () => PlayerService, getUserService: () => UserService) {
    this.#getPlayerService = getPlayerService;
    this.#getUserService = getUserService;
  }

  get #playerService() {
    return this.#getPlayerService();
  }

  get #userService() {
    return this.#getUserService();
  }

  async link(code: string): Promise<"linked" | "unverified" | "failed"> {
    try {
      const tokens = await exchangeCode(code);
      if (!tokens) return "failed";

      const connection = await this.#connect(tokens);
      if (!connection) return "unverified";

      return (await this.#pushLatest(connection)) ? "linked" : "failed";
    } catch (error) {
      this.#logger.error(error);
      return "failed";
    }
  }

  async onPlayerSave(player: Player) {
    if (!this.enabled) return;

    try {
      const now = Date.now();
      const body = getPushBody(player);

      const claimed = await this.#roleConnectionModel
        .findOneAndUpdate(
          {
            uuid: player.uuid,
            pushedAt: { $lte: now - PUSH_INTERVAL },
            pushedBody: { $ne: body },
          },
          { $set: { pushedAt: now } }
        )
        .lean()
        .exec();

      if (claimed) await this.#tryPush(claimed, body);
    } catch (error) {
      this.#logger.error(error);
    }
  }

  async onVerify(id: string, uuid: string) {
    if (!this.enabled) return;

    try {
      const others = await this.#roleConnectionModel
        .find({ uuid, id: { $ne: id } })
        .lean()
        .exec();

      await Promise.all(others.map((connection) => this.#disconnect(connection)));

      const connection = await this.#roleConnectionModel
        .findOneAndUpdate(
          { id },
          { $set: { uuid, pushedAt: Date.now() } },
          { returnDocument: "after" }
        )
        .lean()
        .exec();

      if (connection) await this.#pushLatest(connection);
    } catch (error) {
      this.#logger.error(error);
    }
  }

  async onUnverify(id: string) {
    if (!this.enabled) return;

    try {
      const connection = await this.#roleConnectionModel.findOne({ id }).lean().exec();
      if (connection) await this.#disconnect(connection);
    } catch (error) {
      this.#logger.error(error);
    }
  }

  async #connect(tokens: RESTPostOAuth2AccessTokenResult): Promise<RoleConnection | null> {
    const response = await discordRequest("GET", Routes.user(), tokens.access_token);
    const { id }: RESTGetAPICurrentUserResult = await response.json();
    const user = await this.#userService.get(id);

    if (!user?.uuid) {
      await revokeToken(tokens.access_token);
      return null;
    }

    return this.#roleConnectionModel
      .findOneAndUpdate(
        { id },
        {
          id,
          uuid: user.uuid,
          pushedAt: Date.now(),
          pushedBody: "",
          ...encryptTokens(tokens),
        },
        { upsert: true, returnDocument: "after" }
      )
      .lean()
      .exec();
  }

  async #pushLatest(connection: RoleConnection) {
    try {
      const player = await this.#playerService.get(connection.uuid, CacheLevel.CACHE);
      if (player) return await this.#tryPush(connection, getPushBody(player));
    } catch (error) {
      this.#logger.error(error);
    }

    await this.#retryOnNextSave(connection);
    return false;
  }

  async #tryPush(connection: RoleConnection, body: string) {
    try {
      if (await this.#push(connection, body)) return true;
    } catch (error) {
      this.#logger.error(error);
    }

    await this.#retryOnNextSave(connection);
    return false;
  }

  #retryOnNextSave(connection: RoleConnection) {
    return this.#roleConnectionModel
      .updateOne({ id: connection.id }, { $set: { pushedAt: 0 } })
      .exec();
  }

  async #push(connection: RoleConnection, body: string) {
    const accessToken = await this.#getAccessToken(connection);
    if (!accessToken) return false;

    try {
      await discordRequest("PUT", roleConnectionPath, accessToken, body);
    } catch (error) {
      if (error instanceof DiscordRequestError && error.status === 401) {
        await this.#roleConnectionModel.deleteOne({ id: connection.id }).exec();
        return false;
      }

      throw error;
    }

    await this.#roleConnectionModel
      .updateOne({ id: connection.id }, { $set: { pushedBody: body } })
      .exec();

    return true;
  }

  async #disconnect(connection: RoleConnection) {
    try {
      const accessToken = await this.#getAccessToken(connection);

      // The delete needs the token that revoking invalidates
      if (accessToken) {
        await discordRequest("DELETE", roleConnectionPath, accessToken).finally(() =>
          revokeToken(accessToken)
        );
      }
    } catch (error) {
      this.#logger.error(error);
    } finally {
      await this.#roleConnectionModel.deleteOne({ id: connection.id }).exec();
    }
  }

  async #getAccessToken(connection: RoleConnection) {
    if (connection.expiresAt > Date.now() + TOKEN_EXPIRY_MARGIN)
      return decrypt(connection.accessToken);

    const tokens = await refreshTokens(decrypt(connection.refreshToken));

    if (!tokens) {
      await this.#roleConnectionModel.deleteOne({ id: connection.id }).exec();
      return;
    }

    await this.#roleConnectionModel
      .updateOne({ id: connection.id }, { $set: encryptTokens(tokens) })
      .exec();

    return tokens.access_token;
  }
}

const getPushBody = (player: Player) =>
  JSON.stringify({
    platform_name: "Hypixel",
    platform_username: player.username,
    metadata: getRoleConnectionMetadata(player),
  });

const encryptTokens = (tokens: RESTPostOAuth2AccessTokenResult) => ({
  accessToken: encrypt(tokens.access_token),
  refreshToken: encrypt(tokens.refresh_token),
  expiresAt: Date.now() + tokens.expires_in * 1000,
});

const encrypt = (text: string) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key!, iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);

  return [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64url")).join(".");
};

const decrypt = (payload: string) => {
  const [iv, tag, data] = payload.split(".").map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key!, iv);
  decipher.setAuthTag(tag);

  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
};
