/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import axios, { AxiosInstance, AxiosRequestHeaders, Method, ResponseType } from "axios";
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
import { IMAGE_DOWNLOAD_TIMEOUT, loadImage } from "@statsify/rendering";
import type { SkyBlockSection } from "@statsify/skyblock";

interface ExtraData {
  headers?: AxiosRequestHeaders;
  body?: Record<string, any> | Buffer | string;
  responseType?: ResponseType;
  timeout?: number;
}

// A cold SkyBlock lookup makes up to two slow Hypixel calls before it computes anything.
const SKYBLOCK_REQUEST_TIMEOUT = 30_000;

// TODO: Move dtos in api to @statsify/api-client
interface UpdateUser {
  serverMember?: boolean;
  theme?: UserTheme;
  footer?: UserFooter;
  locale?: string | null;
}

const isProduction = await config("environment") === "prod";

export class ApiService {
  private axios: AxiosInstance;

  public constructor(private apiRoute: string, private apiKey: string) {
    this.axios = axios.create({
      baseURL: this.apiRoute,
      headers: {
        "x-api-key": this.apiKey,
      },
      timeout: 10_000,
    });
  }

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

  public getPlayerAutocomplete(query: string) {
    return this.requestKey<GetPlayerSearchResponse, "players">(
      "/player/search",
      "players",
      { query }
    );
  }

  public getCachedSkyBlockProfiles(tag: string, cache: CacheLevel) {
    return this.requestKey<GetSkyBlockProfilesResponse, "player">(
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
    return this.requestKey<GetSkyBlockProfileResponse, "profile">(
      "/skyblock/profile",
      "profile",
      { player: tag, profile, sections: sections.join(","), cache },
      "GET",
      { timeout: SKYBLOCK_REQUEST_TIMEOUT }
    );
  }

  public getSkyBlockPrice(item: string) {
    return this.requestKey<GetSkyBlockPriceResponse, "price">(
      "/skyblock/price",
      "price",
      { item }
    );
  }

  public getSkyBlockMayor() {
    return this.requestKey<GetSkyBlockMayorResponse, "mayor">("/skyblock/mayor", "mayor");
  }

  public getSkyBlockBingo(player: string) {
    return this.requestKey<GetSkyBlockBingoResponse, "bingo">(
      "/skyblock/bingo",
      "bingo",
      { player }
    );
  }

  public getSkyBlockRankings(player: string) {
    return this.request<PostSkyBlockRankingsResponse[]>(
      "/skyblock/leaderboards/rankings",
      {},
      "POST",
      { body: { player } }
    );
  }

  public getSkyBlockItems(query: string) {
    return this.requestKey<GetSkyBlockItemsResponse, "items">(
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
    return this.request<PostLeaderboardResponse>("/skyblock/leaderboards", {}, "POST", {
      body: {
        field,
        [type === LeaderboardQuery.INPUT ? "player" : type]: input,
      },
    });
  }

  public getGuild(tag: string, type: GuildQuery) {
    return this.requestKey<GetGuildResponse, "guild">("/guild", "guild", {
      guild: tag,
      type,
    });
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
        if (axios.isAxiosError(err)) throw err;
        return null;
      });
  }

  public updateUser(tag: string, update: UpdateUser) {
    return this.request<GetUserResponse>("/user", { tag }, "PATCH", { body: update })
      .then((data) => data.user ?? null)
      .catch((err) => {
        if (axios.isAxiosError(err)) throw err;
        return null;
      });
  }

  public getUserBadge(tag: string) {
    return this.requestImage("/user/badge", { tag }).catch(() => undefined);
  }

  public updateUserBadge(tag: string, badge: Buffer) {
    return this.request<PutUserBadgeResponse>("user/badge", { tag }, "PUT", {
      body: badge,
      headers: { "Content-Type": "image/png" } as AxiosRequestHeaders,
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
        if (axios.isAxiosError(err) && err.response?.status !== 404) throw err;
        return null;
      });
  }

  public unverifyUser(tag: string) {
    return this.request<GetUserResponse>("/user", { tag }, "DELETE")
      .then((data) => data.user ?? null)
      .catch((err) => {
        if (axios.isAxiosError(err)) throw err;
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
    method: Method = "GET",
    extra?: ExtraData
  ) {
    const data = await this.request<T>(url, params, method, extra);

    if (data[key] === undefined || data[key] === null) {
      throw new Error(`Key not found: ${String(key)}`);
    }

    return data[key];
  }

  private async request<T>(
    url: string,
    params: Record<string, unknown> | undefined,
    method: Method = "GET",
    { body, headers, responseType, timeout }: ExtraData = {}
  ): Promise<T> {
    const transaction = Sentry.getCurrentHub().getScope()?.getTransaction();

    const child = transaction?.startChild({
      op: "http.client",
      description: `${method} ${url}`,
    });

    const res = await this.axios.request({
      url,
      method,
      params,
      headers,
      data: body,
      responseType,
      timeout,
    });

    child?.setHttpStatus(res.status);
    child?.finish();

    const data = res.data;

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
