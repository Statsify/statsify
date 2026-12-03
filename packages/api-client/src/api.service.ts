/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import {
  CacheLevel,
  GuildQuery,
  LeaderboardQuery,
} from "./constants.js";
import {
  DeletePlayerResponse,
  GetCommandUsageResponse,
  GetGamecountsResponse,
  GetGuildResponse,
  GetKeyResponse,
  GetPlayerResponse,
  GetPlayerSearchResponse,
  GetSessionResponse,
  GetSkinTexturesResponse,
  GetSkyBlockBingoResponse,
  GetSkyBlockItemsResponse,
  GetSkyBlockMayorResponse,
  GetSkyBlockPriceResponse,
  GetSkyBlockProfileResponse,
  GetSkyBlockProfilesResponse,
  GetStatusResponse,
  GetUserResponse,
  GetWatchdogResponse,
  PostLeaderboardRankingsResponse,
  PostLeaderboardResponse,
  PostSkyBlockRankingsResponse,
  PutUserBadgeResponse,
  SuccessResponse,
} from "#responses";
import { User, UserFooter, UserTheme } from "@statsify/schemas";
import { config } from "@statsify/util";
import { Agent, fetch } from "undici";
import { IMAGE_DOWNLOAD_TIMEOUT, loadImage } from "@statsify/rendering";
import type { SkyBlockSection } from "@statsify/skyblock";

const keepAliveAgent = new Agent({ keepAliveTimeout: 30_000 });

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

interface ExtraData {
  headers?: Record<string, string>;
  body?: Record<string, any> | Buffer;
  responseType?: "json" | "arraybuffer";
  timeout?: number;
}

// A cold SkyBlock lookup makes up to two slow Hypixel calls before it computes anything.
const SKYBLOCK_REQUEST_TIMEOUT = 30_000;

export class ApiRequestError extends Error {
  readonly response?: { status: number; data: unknown };

  constructor(
    message: string,
    response?: { status: number; data: unknown },
    options?: ErrorOptions
  ) {
    super(message, options);
    this.response = response;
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
  #apiRoute: string;
  #apiKey: string;

  constructor(apiRoute: string, apiKey: string) {
    this.#apiRoute = apiRoute;
    this.#apiKey = apiKey;
  }

  getCachedPlayer(tag: string, cache: CacheLevel) {
    return this.#requestKey<GetPlayerResponse, "player">("/player", "player", {
      player: tag,
      cache,
    });
  }

  deletePlayer(tag: string) {
    return this.#request<DeletePlayerResponse>("/player", { player: tag }, "DELETE")
      .then(() => true)
      .catch(() => false);
  }

  getStatus(tag: string) {
    return this.#requestKey<GetStatusResponse, "status">("/player/status", "status", {
      player: tag,
    });
  }

  getPlayerLeaderboard(
    field: string,
    input: string | number,
    type: LeaderboardQuery
  ): Promise<PostLeaderboardResponse | null> {
    return this.#request<PostLeaderboardResponse>("/player/leaderboards", {}, "POST", {
      body: {
        field,
        [type === LeaderboardQuery.INPUT ? "player" : type]: input,
      },
    });
  }

  getPlayerRankings(fields: string[], uuid: string) {
    return this.#request<PostLeaderboardRankingsResponse[]>(
      "/player/leaderboards/rankings",
      {},
      "POST",
      { body: { fields, uuid } }
    );
  }

  getPlayerAutocomplete(query: string) {
    return this.#requestKey<GetPlayerSearchResponse, "players">(
      "/player/search",
      "players",
      { query }
    );
  }

  public getCachedSkyBlockProfiles(tag: string, cache: CacheLevel) {
    return this.#requestKey<GetSkyBlockProfilesResponse, "player">(
      "/skyblock/profiles",
      "player",
      { player: tag, cache },
      "GET",
      { timeout: SKYBLOCK_REQUEST_TIMEOUT }
    );
  }

  public getCachedSkyBlockProfile(
    tag: string,
    sections: SkyBlockSection[],
    cache: CacheLevel,
    profile?: string
  ) {
    return this.#requestKey<GetSkyBlockProfileResponse, "profile">(
      "/skyblock/profile",
      "profile",
      { player: tag, profile, sections: sections.join(","), cache },
      "GET",
      { timeout: SKYBLOCK_REQUEST_TIMEOUT }
    );
  }

  public getSkyBlockPrice(item: string) {
    return this.#requestKey<GetSkyBlockPriceResponse, "price">(
      "/skyblock/price",
      "price",
      { item }
    );
  }

  public getSkyBlockMayor() {
    return this.#requestKey<GetSkyBlockMayorResponse, "mayor">("/skyblock/mayor", "mayor");
  }

  public getSkyBlockBingo(player: string) {
    return this.#requestKey<GetSkyBlockBingoResponse, "bingo">(
      "/skyblock/bingo",
      "bingo",
      { player }
    );
  }

  public getSkyBlockRankings(player: string) {
    return this.#request<PostSkyBlockRankingsResponse[]>(
      "/skyblock/leaderboards/rankings",
      {},
      "POST",
      { body: { player } }
    );
  }

  public getSkyBlockItems(query: string) {
    return this.#requestKey<GetSkyBlockItemsResponse, "items">(
      "/skyblock/items",
      "items",
      { query }
    );
  }

  public getSkyBlockLeaderboard(
    field: string,
    input: string | number,
    type: LeaderboardQuery
  ): Promise<PostLeaderboardResponse | null> {
    return this.#request<PostLeaderboardResponse>("/skyblock/leaderboards", {}, "POST", {
      body: {
        field,
        [type === LeaderboardQuery.INPUT ? "player" : type]: input,
      },
    });
  }

  getGuild(tag: string, type: GuildQuery) {
    return this.#requestKey<GetGuildResponse, "guild">("/guild", "guild", {
      guild: tag,
      type,
    });
  }

  getGuildLeaderboard(
    field: string,
    input: string | number,
    type: LeaderboardQuery
  ): Promise<PostLeaderboardResponse | null> {
    return this.#request<PostLeaderboardResponse>("/guild/leaderboards", {}, "POST", {
      body: {
        field,
        [type === LeaderboardQuery.INPUT ? "guild" : type]: input,
      },
    });
  }

  getGuildRankings(fields: string[], id: string) {
    return this.#request<PostLeaderboardRankingsResponse[]>(
      "/guild/leaderboards/rankings",
      {},
      "POST",
      {
        body: { fields, id },
      }
    );
  }

  async getWatchdog() {
    return this.#requestKey<GetWatchdogResponse, "watchdog">(
      "/hypixelresources/watchdog",
      "watchdog"
    );
  }

  async getGamecounts() {
    return this.#requestKey<GetGamecountsResponse, "gamecounts">(
      "/hypixelresources/gamecounts",
      "gamecounts"
    );
  }

  async getPlayerHead(uuid: string, size?: number) {
    return this.#requestImage(
      isProduction ? "https://api.statsify.net/skin/head" : "/skin/head",
      {
        uuid,
        size,
      }
    );
  }

  getPlayerSkin(uuid: string, user: User | null) {
    const route = User.hasExtrudedSkins(user) ? "skin/extruded" : "skin";
    return this.#requestImage(isProduction ? `https://api.statsify.net/${route}` : `/${route}`, {
      uuid,
    });
  }

  getPlayerSkinTextures(tag: string) {
    return this.#requestKey<GetSkinTexturesResponse, "skin">("/skin/textures", "skin", {
      player: tag,
    });
  }

  getPlayerSession(tag: string, userUuid?: string) {
    return this.#requestKey<GetSessionResponse, "player">("/session", "player", {
      player: tag,
      userUuid,
    });
  }

  resetPlayerSession(
    tag: string
  ) {
    return this.#request<GetPlayerResponse>(
      "/session",
      { player: tag },
      "PATCH"
    );
  }

  deletePlayerSession(
    id: string
  ) {
    return this.#request<SuccessResponse>(
      "/session",
      { id },
      "DELETE"
    );
  }

  getKey() {
    return this.#requestKey<GetKeyResponse, "key">("/auth/key", "key");
  }

  getUser(tag: string) {
    return this.#request<GetUserResponse>("/user", { tag })
      .then((data) => data.user ?? null)
      .catch((err) => {
        if (err instanceof ApiRequestError) throw err;
        return null;
      });
  }

  updateUser(tag: string, update: UpdateUser) {
    return this.#request<GetUserResponse>("/user", { tag }, "PATCH", { body: update })
      .then((data) => data.user ?? null)
      .catch((err) => {
        if (err instanceof ApiRequestError) throw err;
        return null;
      });
  }

  getUserBadge(tag: string) {
    return this.#requestImage("/user/badge", { tag }).catch(() => undefined);
  }

  updateUserBadge(tag: string, badge: Buffer) {
    return this.#request<PutUserBadgeResponse>("user/badge", { tag }, "PUT", {
      body: badge,
      headers: { "Content-Type": "image/png" },
    });
  }

  deleteUserBadge(tag: string) {
    return this.#request<PutUserBadgeResponse>("user/badge", { tag }, "DELETE");
  }

  verifyUser(codeOrUuid: string, id: string) {
    return this.#request<GetUserResponse>(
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

  unverifyUser(tag: string) {
    return this.#request<GetUserResponse>("/user", { tag }, "DELETE")
      .then((data) => data.user ?? null)
      .catch((err) => {
        if (err instanceof ApiRequestError) throw err;
        return null;
      });
  }

  getCommandUsage() {
    return this.#requestKey<GetCommandUsageResponse, "usage">(
      "/commands",
      "usage",
      {}
    ).catch(() => null);
  }

  incrementCommand(command: string) {
    return this.#request("/commands", { command }, "PATCH");
  }

  async #requestKey<T, K extends keyof T>(
    url: string,
    key: K,
    params?: Record<string, unknown>,
    method: Method = "GET",
    extra?: ExtraData
  ) {
    const data = await this.#request<T>(url, params, method, extra);

    if (data[key] === undefined || data[key] === null) {
      throw new Error(`Key not found: ${String(key)}`);
    }

    return data[key];
  }

  async #request<T>(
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

    const baseUrl = this.#apiRoute.endsWith("/") ? this.#apiRoute : `${this.#apiRoute}/`;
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
        "x-api-key": this.#apiKey,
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

  async #requestImage(url: string, params?: Record<string, unknown>) {
    const buffer = await this.#request<Buffer>(url, params, "GET", {
      responseType: "arraybuffer",
      timeout: IMAGE_DOWNLOAD_TIMEOUT,
    });

    return loadImage(buffer);
  }
}
