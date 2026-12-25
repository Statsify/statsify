/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Agent, type Response, fetch } from "undici";
import { CacheLevel } from "@statsify/api-client";
import { GameCounts, Guild, Player, RecentGame, Status, Watchdog } from "@statsify/schemas";
import type { APIData } from "@statsify/util";
import { config } from "@statsify/config";
import {
  appendRequestAttribute,
  captureRecoveredError,
  getRequestAttributes,
  incrementRequestAttributes,
  isRetryableStatus,
  setRequestAttributes,
} from "@statsify/logger";

export const keepAliveAgent = new Agent({ keepAliveTimeout: 30_000 });

const HYPIXEL_API_URL = "https://api.hypixel.net/";
const hypixelApiKey = await config("hypixelApi.key");
const hypixelApiTimeout = await config("hypixelApi.timeout", { default: 5000 });

class HypixelRequestError extends Error {
  readonly status?: number;

  constructor(message: string, { cause, status }: { cause: unknown; status?: number }) {
    super(message, { cause });
    this.name = "HypixelRequestError";
    this.status = status;
  }
}

const recover =
  <F>(fallback: F) =>
  (error: unknown) => {
    const isRequestError = error instanceof HypixelRequestError;
    const status = isRequestError ? error.status : undefined;

    captureRecoveredError(error, {
      code: status,
      retryable: isRequestError && isRetryableStatus(status),
    });

    return fallback;
  };

const recordRequest = (endpoint: string, start: number, response?: Response) => {
  const duration = Math.round(performance.now() - start);

  const {
    "hypixel.slowest.duration_ms": slowest = 0,
    "hypixel.ratelimit.remaining": remaining = Infinity,
  } = getRequestAttributes();

  incrementRequestAttributes({
    "hypixel.request.count": 1,
    "hypixel.request.duration_ms": duration,
  });

  if (duration >= slowest) {
    setRequestAttributes({
      "hypixel.slowest.endpoint": endpoint,
      "hypixel.slowest.duration_ms": duration,
    });
  }

  if (!response) return;

  appendRequestAttribute("hypixel.response.status_codes", response.status);

  const rateLimitRemaining = response.headers.get("ratelimit-remaining");

  if (rateLimitRemaining !== null) {
    setRequestAttributes({
      "hypixel.ratelimit.remaining": Math.min(Number(rateLimitRemaining), remaining),
    });
  }
};

export class HypixelService {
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
      .catch(recover(null));
  }

  getGuild(tag: string, type: "name" | "id" | "player") {
    return this.#request<APIData>("/guild", { [type]: tag })
      .then((data) => {
        if (data.guild) return new Guild(data.guild);
        return null;
      })
      .catch(recover(null));
  }

  getRecentGames(uuid: string): Promise<RecentGame[]> {
    return this.#request<APIData>("/recentgames", { uuid })
      .then((data) => {
        if (data.games) return data.games.map((game: APIData) => new RecentGame(game));
        return [];
      })
      .catch(recover([]));
  }

  getStatus(uuid: string) {
    return this.#request<APIData>("/status", { uuid })
      .then((data) => {
        if (data.session) return new Status(data.session);
        return null;
      })
      .catch(recover(null));
  }

  getWatchdog() {
    return this.#request<APIData>("/watchdogstats")
      .then((data) => new Watchdog(data))
      .catch(recover(null));
  }

  getGameCounts() {
    return this.#request<APIData>("/gamecounts")
      .then((data) => {
        if (data.games) return new GameCounts(data.games);
        return null;
      })
      .catch(recover(null));
  }

  async getResources(resource: string, forceUpdate = false) {
    if (this.#resources.has(resource) && !forceUpdate) return this.#resources.get(resource);

    const resourceData = await this.#request<APIData>(`/resources/${resource}`).catch(
      recover(null)
    );

    if (resourceData) this.#resources.set(resource, resourceData);

    return this.#resources.get(resource);
  }

  async #request<T>(url: string, params?: Record<string, string>): Promise<T> {
    const requestUrl = new URL(url, HYPIXEL_API_URL);
    requestUrl.search = new URLSearchParams(params).toString();

    const start = performance.now();
    let response: Response | undefined;

    try {
      response = await fetch(requestUrl, {
        headers: { "API-Key": hypixelApiKey },
        dispatcher: keepAliveAgent,
        signal: AbortSignal.timeout(hypixelApiTimeout),
      });

      if (!response.ok) throw new Error(`Request failed with status code ${response.status}`);

      const body = (await response.json()) as T;
      return body;
    } catch (err) {
      throw new HypixelRequestError(
        `Fetching ${url} failed with reason: ${(err as Error).message}`,
        {
          cause: err,
          status: response?.ok === false ? response.status : undefined,
        }
      );
    } finally {
      recordRequest(url, start, response);
    }
  }
}
