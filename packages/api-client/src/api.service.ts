/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import {
  AutocompleteType,
  CacheLevel,
  GuildQuery,
  LeaderboardQuery,
} from "./constants.js";
import {
  DeletePlayerResponse,
  GetAutocompleteResponse,
  GetCommandUsageResponse,
  GetGamecountsResponse,
  GetGuildResponse,
  GetKeyResponse,
  GetPlayerResponse,
  GetSessionResponse,
  GetSkinTexturesResponse,
  GetStatusResponse,
  GetUserResponse,
  GetWatchdogResponse,
  PostLeaderboardRankingsResponse,
  PostLeaderboardResponse,
  PutUserBadgeResponse,
  SuccessResponse,
} from "#responses";
import { User, UserFooter, UserTheme } from "@statsify/schemas";
import { config } from "@statsify/util";
import { Agent, fetch } from "undici";
import { IMAGE_DOWNLOAD_TIMEOUT, loadImage } from "@statsify/rendering";

const keepAliveAgent = new Agent({ keepAliveTimeout: 30_000 });

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

interface ExtraData {
  headers?: Record<string, string>;
  body?: Record<string, any> | Buffer;
  responseType?: "json" | "arraybuffer";
  timeout?: number;
}

export class ApiRequestError extends Error {
  public constructor(
    message: string,
    public readonly response?: { status: number; data: unknown },
    options?: ErrorOptions
  ) {
    super(message, options);
  }
}

// TODO: Move dtos in api to @statsify/api-client
interface UpdateUser {
  serverMember?: boolean;
  theme?: UserTheme;
  footer?: UserFooter;
  locale?: string | null;
}

const isProduction = await config("environment") === "prod";

export class ApiService {
  public constructor(private apiRoute: string, private apiKey: string) {}

  public getCachedPlayer(tag: string, cache: CacheLevel) {
    return this.requestKey<GetPlayerResponse, "player">("/player", "player", {
      player: tag,
      cache,
    });
  }

  public deletePlayer(tag: string) {
    return this.request<DeletePlayerResponse>("/player", { player: tag }, "DELETE")
      .then(() => true)
      .catch(() => false);
  }

  public getStatus(tag: string) {
    return this.requestKey<GetStatusResponse, "status">("/player/status", "status", {
      player: tag,
    });
  }

  public getPlayerLeaderboard(
    field: string,
    input: string | number,
    type: LeaderboardQuery
  ): Promise<PostLeaderboardResponse | null> {
    return this.request<PostLeaderboardResponse>("/player/leaderboards", {}, "POST", {
      body: {
        field,
        [type === LeaderboardQuery.INPUT ? "player" : type]: input,
      },
    });
  }

  public getPlayerRankings(fields: string[], uuid: string) {
    return this.request<PostLeaderboardRankingsResponse[]>(
      "/player/leaderboards/rankings",
      {},
      "POST",
      { body: { fields, uuid } }
    );
  }

  public getGuild(tag: string, type: GuildQuery) {
    return this.requestKey<GetGuildResponse, "guild">("/guild", "guild", {
      guild: tag,
      type,
    });
  }

  public getAutocomplete(type: AutocompleteType, id: string, query: string) {
    return this.requestKey<GetAutocompleteResponse, "names">("/autocomplete", "names", {
      type,
      id,
      query,
    });
  }

  public addAutocompleteHistory(type: AutocompleteType, id: string, name: string) {
    return this.request<SuccessResponse>("/autocomplete/history", {}, "POST", {
      body: { type, id, name },
    });
  }

  public clearAutocompleteHistory(id: string) {
    return this.request<SuccessResponse>("/autocomplete/history", { id }, "DELETE");
  }

  public getGuildLeaderboard(
    field: string,
    input: string | number,
    type: LeaderboardQuery
  ): Promise<PostLeaderboardResponse | null> {
    return this.request<PostLeaderboardResponse>("/guild/leaderboards", {}, "POST", {
      body: {
        field,
        [type === LeaderboardQuery.INPUT ? "guild" : type]: input,
      },
    });
  }

  public getGuildRankings(fields: string[], id: string) {
    return this.request<PostLeaderboardRankingsResponse[]>(
      "/guild/leaderboards/rankings",
      {},
      "POST",
      {
        body: { fields, id },
      }
    );
  }

  public async getWatchdog() {
    return this.requestKey<GetWatchdogResponse, "watchdog">(
      "/hypixelresources/watchdog",
      "watchdog"
    );
  }

  public async getGamecounts() {
    return this.requestKey<GetGamecountsResponse, "gamecounts">(
      "/hypixelresources/gamecounts",
      "gamecounts"
    );
  }

  public async getPlayerHead(uuid: string, size?: number) {
    return this.requestImage(
      isProduction ? "https://api.statsify.net/skin/head" : "/skin/head",
      {
        uuid,
        size,
      }
    );
  }

  public getPlayerSkin(uuid: string, user: User | null) {
    const route = User.hasExtrudedSkins(user) ? "skin/extruded" : "skin";
    return this.requestImage(isProduction ? `https://api.statsify.net/${route}` : `/${route}`, {
      uuid,
    });
  }

  public getPlayerSkinTextures(tag: string) {
    return this.requestKey<GetSkinTexturesResponse, "skin">("/skin/textures", "skin", {
      player: tag,
    });
  }

  public getPlayerSession(tag: string, userUuid?: string) {
    return this.requestKey<GetSessionResponse, "player">("/session", "player", {
      player: tag,
      userUuid,
    });
  }

  public resetPlayerSession(
    tag: string
  ) {
    return this.request<GetPlayerResponse>(
      "/session",
      { player: tag },
      "PATCH"
    );
  }

  public deletePlayerSession(
    id: string
  ) {
    return this.request<SuccessResponse>(
      "/session",
      { id },
      "DELETE"
    );
  }

  public getKey() {
    return this.requestKey<GetKeyResponse, "key">("/auth/key", "key");
  }

  public getUser(tag: string) {
    return this.request<GetUserResponse>("/user", { tag })
      .then((data) => data.user ?? null)
      .catch((err) => {
        if (err instanceof ApiRequestError) throw err;
        return null;
      });
  }

  public updateUser(tag: string, update: UpdateUser) {
    return this.request<GetUserResponse>("/user", { tag }, "PATCH", { body: update })
      .then((data) => data.user ?? null)
      .catch((err) => {
        if (err instanceof ApiRequestError) throw err;
        return null;
      });
  }

  public getUserBadge(tag: string) {
    return this.requestImage("/user/badge", { tag }).catch(() => undefined);
  }

  public updateUserBadge(tag: string, badge: Buffer) {
    return this.request<PutUserBadgeResponse>("user/badge", { tag }, "PUT", {
      body: badge,
      headers: { "Content-Type": "image/png" },
    });
  }

  public deleteUserBadge(tag: string) {
    return this.request<PutUserBadgeResponse>("user/badge", { tag }, "DELETE");
  }

  public verifyUser(codeOrUuid: string, id: string) {
    return this.request<GetUserResponse>(
      "/user",
      { [codeOrUuid.length >= 32 ? "uuid" : "code"]: codeOrUuid, id },
      "PUT"
    )
      .then((data) => data.user ?? null)
      .catch((err) => {
        if (err instanceof ApiRequestError && err.response?.status !== 404) throw err;
        return null;
      });
  }

  public unverifyUser(tag: string) {
    return this.request<GetUserResponse>("/user", { tag }, "DELETE")
      .then((data) => data.user ?? null)
      .catch((err) => {
        if (err instanceof ApiRequestError) throw err;
        return null;
      });
  }

  public getCommandUsage() {
    return this.requestKey<GetCommandUsageResponse, "usage">(
      "/commands",
      "usage",
      {}
    ).catch(() => null);
  }

  public incrementCommand(command: string) {
    return this.request("/commands", { command }, "PATCH");
  }

  private async requestKey<T, K extends keyof T>(
    url: string,
    key: K,
    params?: Record<string, unknown>,
    method: Method = "GET"
  ) {
    const data = await this.request<T>(url, params, method);

    if (data[key] === undefined || data[key] === null) {
      throw new Error(`Key not found: ${String(key)}`);
    }

    return data[key];
  }

  private async request<T>(
    url: string,
    params: Record<string, unknown> | undefined,
    method: Method = "GET",
    { body, headers, responseType = "json", timeout = 10_000 }: ExtraData = {}
  ): Promise<T> {
    const transaction = Sentry.getCurrentHub().getScope()?.getTransaction();

    const child = transaction?.startChild({
      op: "http.client",
      description: `${method} ${url}`,
    });

    const baseUrl = this.apiRoute.endsWith("/") ? this.apiRoute : `${this.apiRoute}/`;
    const requestUrl = new URL(url.replace(/^\//, ""), baseUrl);

    for (const [key, value] of Object.entries(params ?? {})) {
      if (value !== undefined && value !== null) {
        requestUrl.searchParams.set(key, String(value));
      }
    }

    const isJson = body !== undefined && !Buffer.isBuffer(body);

    const toRequestError = (error: Error) =>
      new ApiRequestError(`${method} ${url} failed: ${error.message}`, undefined, {
        cause: error,
      });

    const response = await fetch(requestUrl, {
      method,
      headers: {
        "x-api-key": this.apiKey,
        ...(isJson && { "Content-Type": "application/json" }),
        ...headers,
      },
      body: isJson ? JSON.stringify(body) : body && new Uint8Array(body),
      dispatcher: keepAliveAgent,
      signal: AbortSignal.timeout(timeout),
    }).catch((error) => {
      throw toRequestError(error);
    });

    child?.setHttpStatus(response.status);
    child?.finish();

    if (!response.ok) {
      const data = await response.json().catch(() => undefined);

      throw new ApiRequestError(`${method} ${url} failed with status code ${response.status}`, {
        status: response.status,
        data,
      });
    }

    const data: any = await (
      responseType === "arraybuffer"
        ? response.arrayBuffer().then((buffer) => Buffer.from(buffer))
        : response.json()
    ).catch((error) => {
      throw toRequestError(error);
    });

    if (data.success === false) throw new Error("API request was unsuccessful");

    return data;
  }

  private async requestImage(url: string, params?: Record<string, unknown>) {
    const buffer = await this.request<Buffer>(url, params, "GET", {
      responseType: "arraybuffer",
      timeout: IMAGE_DOWNLOAD_TIMEOUT,
    });

    return loadImage(buffer);
  }
}
