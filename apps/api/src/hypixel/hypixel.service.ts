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
import { GameCounts, Guild, Player, RecentGame, Status, Watchdog } from "@statsify/schemas";
import { Logger } from "@statsify/logger";
import type { APIData } from "@statsify/util";
import { config } from "@statsify/config";

export const keepAliveAgent = new Agent({ keepAliveTimeout: 30_000 });

const HYPIXEL_API_URL = "https://api.hypixel.net/";
const hypixelApiKey = await config("hypixelApi.key");
const hypixelApiTimeout = await config("hypixelApi.timeout", { default: 5000 });

const logger = new Logger("HypixelService");

export function shouldCache(expirey: number, cache: CacheLevel): boolean {
  return cache !== CacheLevel.LIVE && (cache === CacheLevel.CACHE_ONLY || Date.now() < expirey);
}

export function getHypixelPlayer(tag: string) {
  return request<APIData>("/player", { [tag.length > 16 ? "uuid" : "name"]: tag })
    .then((data) => {
      if (data.player) return new Player(data.player);
      return null;
    })
    .catch((err) => {
      logger.error(err);
      return null;
    });
}

export function getHypixelGuild(tag: string, type: "name" | "id" | "player") {
  return request<APIData>("/guild", { [type]: tag })
    .then((data) => {
      if (data.guild) return new Guild(data.guild);
      return null;
    })
    .catch((err) => {
      logger.error(err);
      return null;
    });
}

export function getRecentGames(uuid: string): Promise<RecentGame[]> {
  return request<APIData>("/recentgames", { uuid })
    .then((data) => {
      if (data.games) return data.games.map((game: APIData) => new RecentGame(game));
      return [];
    })
    .catch((err) => {
      logger.error(err);
      return [];
    });
}

export function getHypixelStatus(uuid: string) {
  return request<APIData>("/status", { uuid })
    .then((data) => {
      if (data.session) return new Status(data.session);
      return null;
    })
    .catch((err) => {
      logger.error(err);
      return null;
    });
}

export function getWatchdog() {
  return request<APIData>("/watchdogstats")
    .then((data) => new Watchdog(data))
    .catch((err) => {
      logger.error(err);
      return null;
    });
}

export function getGameCounts() {
  return request<APIData>("/gamecounts")
    .then((data) => {
      if (data.games) return new GameCounts(data.games);
      return null;
    })
    .catch((err) => {
      logger.error(err);
      return null;
    });
}

async function request<T>(url: string, params?: Record<string, string>): Promise<T> {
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
