/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";
import type { Image } from "skia-canvas";
import { ORPCError } from "@orpc/server";
import { PlayerNotFoundException } from "@statsify/api-client";
import { Skin } from "@statsify/schemas";
import { IMAGE_DOWNLOAD_TIMEOUT, loadImage, renderHead } from "@statsify/rendering";
import { fetch } from "undici";
import { getDefaultSkin } from "@statsify/assets";
import { keepAliveAgent } from "#hypixel";
import { getModelForClass } from "@typegoose/typegoose";
import { renderSkin } from "@statsify/skin-renderer";
import { rootLogger } from "../logger.ts";

const logger = rootLogger.child({ context: "SkinService" });

const MOJANG_REQUEST_TIMEOUT = 5_000;

export interface SkinRender {
  image: Buffer;
  cacheable: boolean;
}

export class SkinService {
  readonly #skinModel = getModelForClass(Skin);

  async getHead(uuid: string, size: number): Promise<SkinRender> {
    const { skin, cacheable } = await this.#getSkinImage(uuid);
    return { image: await renderHead(skin, size), cacheable };
  }

  async getRender(uuid: string, extruded: boolean): Promise<SkinRender> {
    const { skin, slim, cacheable } = await this.#getSkinImage(uuid);
    // This field is set by loadImage from `@statsify/rendering`
    const { _data: buffer } = skin as unknown as { _data: Buffer };
    return { image: await renderSkin(buffer, slim, extruded), cacheable };
  }

  async getSkin(tag: string): Promise<Skin> {
    tag = tag.replaceAll("-", "").toLowerCase();
    const isUsername = tag.length <= 16;

    const cachedSkin = await this.#skinModel
      .findOne()
      .where(isUsername ? "usernameToLower" : "uuid")
      .equals(tag)
      .lean()
      .exec();

    if (cachedSkin && Date.now() < cachedSkin.expiresAt) {
      return cachedSkin;
    }

    const uuid = isUsername ? await this.#getUuid(tag) : tag;

    const skin = await this.#requestSkin(uuid).catch((error) => {
      if (cachedSkin) return cachedSkin;
      throw error;
    });

    // Cache for 3 hours
    skin.expiresAt = Date.now() + 1000 * 60 * 60 * 3;

    await this.#skinModel.replaceOne({ uuid }, skin, { upsert: true }).lean().exec();

    return skin;
  }

  async #getSkinImage(uuid: string): Promise<{ skin: Image; slim: boolean; cacheable: boolean }> {
    try {
      const { skinUrl, slim } = await this.getSkin(uuid);
      const skin = await loadImage(await this.#requestTexture(skinUrl));
      return { skin, slim: slim ?? false, cacheable: true };
    } catch (error) {
      const cacheable = error instanceof PlayerNotFoundException;

      if (!cacheable) logger.error(error);
      const { texture, slim } = getDefaultSkin(uuid);

      return { skin: await loadImage(texture), slim, cacheable };
    }
  }

  async #requestTexture(url: string) {
    const response = await fetch(url.replace(/^http:/, "https:"), {
      dispatcher: keepAliveAgent,
      signal: AbortSignal.timeout(IMAGE_DOWNLOAD_TIMEOUT),
    });

    if (!response.ok) throw new Error(`Fetching ${url} failed with status code ${response.status}`);

    return Buffer.from(await response.arrayBuffer());
  }

  async #getUuid(username: string): Promise<string> {
    const response = await fetch(`https://api.mojang.com/users/profiles/minecraft/${username}`, {
      dispatcher: keepAliveAgent,
      signal: AbortSignal.timeout(MOJANG_REQUEST_TIMEOUT),
    });

    if (response.status === 404) throw new PlayerNotFoundException();
    if (!response.ok) throw new ORPCError("INTERNAL_SERVER_ERROR");

    const body = (await response.json()) as MojangProfile;
    return body.id;
  }

  async #requestSkin(uuid: string) {
    const response = await fetch(
      `https://sessionserver.mojang.com/session/minecraft/profile/${uuid}`,
      {
        dispatcher: keepAliveAgent,
        signal: AbortSignal.timeout(MOJANG_REQUEST_TIMEOUT),
      }
    );

    if (response.status === 204) throw new PlayerNotFoundException();
    if (response.status !== 200) throw new ORPCError("INTERNAL_SERVER_ERROR");

    const body = (await response.json()) as APIData;

    return new Skin(body);
  }
}

interface MojangProfile {
  id: string;
  name: string;
  legacy?: true;
  demo?: true;
}
