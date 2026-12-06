/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { Agent, fetch } from "undici";
import { CacheLevel } from "@statsify/api-client";
import {
  GameCountsSchema,
  GuildSchema,
  PlayerSchema,
  type RecentGame,
  RecentGameSchema,
  StatusSchema,
  WatchdogSchema,
  compute,
  gameCounts,
  guild,
  player,
  recentGame,
  status,
  watchdog,
} from "@statsify/schemas";
import { Injectable } from "@nestjs/common";
import { Logger } from "@statsify/logger";
import type { APIData } from "@statsify/util";
import { config } from "@statsify/config";

export const keepAliveAgent = new Agent({ keepAliveTimeout: 30_000 });

const HYPIXEL_API_URL = "https://api.hypixel.net/";
const hypixelApiKey = await config("hypixelApi.key");
const hypixelApiTimeout = await config("hypixelApi.timeout", { default: 5000 });

@Injectable()
export class HypixelService {
  private readonly logger = new Logger("HypixelService");
  private resources = new Map<string, APIData>();

  shouldCache(expirey: number, cache: CacheLevel): boolean {
    return cache !== CacheLevel.LIVE && (cache === CacheLevel.CACHE_ONLY || Date.now() < expirey);
  }

  getPlayer(tag: string) {
    return this.request<APIData>("/player", { [tag.length > 16 ? "uuid" : "name"]: tag })
      .then((data) => {
        if (data.player) return compute(PlayerSchema, player(data.player));
        return null;
      })
      .catch((err) => {
        this.logger.error(err);
        return null;
      });
  }

  getGuild(tag: string, type: "name" | "id" | "player") {
    return this.request<APIData>("/guild", { [type]: tag })
      .then((data) => {
        if (data.guild) return compute(GuildSchema, guild(data.guild));
        return null;
      })
      .catch((err) => {
        this.logger.error(err);
        return null;
      });
  }

  getRecentGames(uuid: string): Promise<RecentGame[]> {
    return this.request<APIData>("/recentgames", { uuid })
      .then((data) => {
        if (data.games)
          return data.games.map((game: APIData) => compute(RecentGameSchema, recentGame(game)));
        return [];
      })
      .catch((err) => {
        this.logger.error(err);
        return [];
      });
  }

  getStatus(uuid: string) {
    return this.request<APIData>("/status", { uuid })
      .then((data) => {
        if (data.session) return compute(StatusSchema, status(data.session));
        return null;
      })
      .catch((err) => {
        this.logger.error(err);
        return null;
      });
  }

  getWatchdog() {
    return this.request<APIData>("/watchdogstats")
      .then((data) => compute(WatchdogSchema, watchdog(data)))
      .catch((err) => {
        this.logger.error(err);
        return null;
      });
  }

  getGameCounts() {
    return this.request<APIData>("/gamecounts")
      .then((data) => {
        if (data.games) return compute(GameCountsSchema, gameCounts(data.games));
        return null;
      })
      .catch((err) => {
        this.logger.error(err);
        return null;
      });
  }

  async getResources(resource: string, forceUpdate = false) {
    if (this.resources.has(resource) && !forceUpdate) return this.resources.get(resource);

    const resourceData = await this.request<APIData>(`/resources/${resource}`).catch((err) => {
      this.logger.error(err);
      return null;
    });

    if (resourceData) this.resources.set(resource, resourceData);

    return this.resources.get(resource);
  }

  private async request<T>(url: string, params?: Record<string, string>): Promise<T> {
    const transaction = Sentry.getCurrentHub().getScope()?.getTransaction();
    const requestUrl = new URL(url, HYPIXEL_API_URL);

    const child = transaction?.startChild({
      op: "http.client",
      description: `GET ${requestUrl}`,
    });

    requestUrl.search = new URLSearchParams(params).toString();

    try {
      const response = await fetch(requestUrl, {
        headers: { "API-Key": hypixelApiKey },
        dispatcher: keepAliveAgent,
        signal: AbortSignal.timeout(hypixelApiTimeout),
      });

      child?.setHttpStatus(response.status);
      child?.finish();

      if (!response.ok) throw new Error(`Request failed with status code ${response.status}`);

      const body = (await response.json()) as T;
      return body;
    } catch (err) {
      throw new Error(`Fetching ${url} failed with reason: ${(err as Error).message}`, {
        cause: err,
      });
    }
  }
}
