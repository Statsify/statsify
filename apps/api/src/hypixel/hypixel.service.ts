/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Agent, fetch } from "undici";
import { CacheLevel } from "@statsify/api-client";
import { GameCounts, Guild, Player, RecentGame, Status, Watchdog } from "@statsify/schemas";
import { Logger } from "@statsify/logger";
import type { APIData } from "@statsify/util";
import { config } from "@statsify/config";
import { PlayerSearchBy, type PlayerInput } from "@statsify/contract";
import { AsyncResult, Result } from "typescript-result";

export const keepAliveAgent = new Agent({ keepAliveTimeout: 30_000 });

const HYPIXEL_API_URL = "https://api.hypixel.net";
const hypixelApiKey = await config("hypixelApi.key");
const hypixelApiTimeout = await config("hypixelApi.timeout", { default: 5000 });

export function fetchPlayer(input: PlayerInput) {
  const params: Record<string, string> =
    input.kind === PlayerSearchBy.Id ? { uuid: input.id } : { name: input.name };

  return fetchHypixel("/player", params).map((data) => new Player(data as APIData));
}

function fetchHypixel(
  path: `/${string}`,
  params?: Record<string, string>
): AsyncResult<unknown, Error> {
  const url = new URL(path, HYPIXEL_API_URL);
  if (params) {
    url.search = new URLSearchParams(params).toString();
  }

  return Result.gen(async function* () {
    const response = yield* Result.fromAsyncCatching(() =>
      fetch(url, {
        headers: { "API-Key": hypixelApiKey },
        dispatcher: keepAliveAgent,
        signal: AbortSignal.timeout(hypixelApiTimeout),
      })
    );

    if (!response.ok) {
      return Result.error(new Error(`Request failed with status code ${response.status}`));
    }

    const body = yield* Result.fromAsyncCatching(() => response.json());

    return Result.ok(body);
  });
}

export class HypixelService {
  readonly #logger = new Logger("HypixelService");
  #resources = new Map<string, APIData>();

  shouldCache(expirey: number, cache: CacheLevel): boolean {
    return cache !== CacheLevel.LIVE && (cache === CacheLevel.CACHE_ONLY || Date.now() < expirey);
  }

  getPlayer(tag: string) {
    return this.#request<APIData>("/player", { [tag.length > 16 ? "uuid" : "name"]: tag })
      .then((data) => {
        if (data.player) return new Player(data.player);
        return null;
      })
      .catch((err) => {
        this.#logger.error(err);
        return null;
      });
  }

  getGuild(tag: string, type: "name" | "id" | "player") {
    return this.#request<APIData>("/guild", { [type]: tag })
      .then((data) => {
        if (data.guild) return new Guild(data.guild);
        return null;
      })
      .catch((err) => {
        this.#logger.error(err);
        return null;
      });
  }

  getRecentGames(uuid: string): Promise<RecentGame[]> {
    return this.#request<APIData>("/recentgames", { uuid })
      .then((data) => {
        if (data.games) return data.games.map((game: APIData) => new RecentGame(game));
        return [];
      })
      .catch((err) => {
        this.#logger.error(err);
        return [];
      });
  }

  getStatus(uuid: string) {
    return this.#request<APIData>("/status", { uuid })
      .then((data) => {
        if (data.session) return new Status(data.session);
        return null;
      })
      .catch((err) => {
        this.#logger.error(err);
        return null;
      });
  }

  getWatchdog() {
    return this.#request<APIData>("/watchdogstats")
      .then((data) => new Watchdog(data))
      .catch((err) => {
        this.#logger.error(err);
        return null;
      });
  }

  getGameCounts() {
    return this.#request<APIData>("/gamecounts")
      .then((data) => {
        if (data.games) return new GameCounts(data.games);
        return null;
      })
      .catch((err) => {
        this.#logger.error(err);
        return null;
      });
  }

  async getResources(resource: string, forceUpdate = false) {
    if (this.#resources.has(resource) && !forceUpdate) return this.#resources.get(resource);

    const resourceData = await this.#request<APIData>(`/resources/${resource}`).catch((err) => {
      this.#logger.error(err);
      return null;
    });

    if (resourceData) this.#resources.set(resource, resourceData);

    return this.#resources.get(resource);
  }

  async #request<T>(url: string, params?: Record<string, string>): Promise<T> {
    const requestUrl = new URL(url, HYPIXEL_API_URL);
    requestUrl.search = new URLSearchParams(params).toString();

    try {
      const response = await fetch(requestUrl, {
        headers: { "API-Key": hypixelApiKey },
        dispatcher: keepAliveAgent,
        signal: AbortSignal.timeout(hypixelApiTimeout),
      });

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
