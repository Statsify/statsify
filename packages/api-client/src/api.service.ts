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

  // `armor` is the /skin route's armor JSON
  public getPlayerSkin(uuid: string, user: User | null, armor?: object) {
    const route = User.hasExtrudedSkins(user) ? "skin/extruded" : "skin";
    return this.#requestImage(isProduction ? `https://api.statsify.net/${route}` : `/${route}`, {
      uuid,
      armor: armor && JSON.stringify(armor),
    });
  }

  // The cosmetics are the player's stored Turbo Kart Racers values, passed through as is
  public getKartRender(
    uuid: string | undefined,
    user: User | null,
    cosmetics: { kart: string; helmet?: string; jacket?: string; pants?: string; shoes?: string }
  ) {
    return this.#requestImage(isProduction ? "https://api.statsify.net/skin/kart" : "/skin/kart", {
      uuid,
      ...cosmetics,
      extruded: User.hasExtrudedSkins(user),
    });
  }

  // The cosmetics are the player's stored Warlords values
  public getWarlordsRender(
    uuid: string | undefined,
    user: User | null,
    cosmetics: {
      class?: string;
      helmet?: number;
      armor?: number;
      team?: "blue" | "red";
      weapon?: string;
      mount?: string;
    }
  ) {
    return this.#requestImage(
      isProduction ? "https://api.statsify.net/skin/warlords" : "/skin/warlords",
      { uuid, ...cosmetics, extruded: User.hasExtrudedSkins(user) }
    );
  }

  // The hero and master are the player's stored active_class and masterArmor_<hero>
  public getSmashRender(hero: string, { master }: { master?: boolean } = {}) {
    return this.#requestImage(
      isProduction ? "https://api.statsify.net/skin/smash" : "/skin/smash",
      { hero, master }
    );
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
    method: Method = "GET"
  ) {
    const data = await this.#request<T>(url, params, method);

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
