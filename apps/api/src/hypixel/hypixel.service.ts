/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Agent, type Response, fetch } from "undici";
import { CacheLevel } from "@statsify/api-client";
import {
  GameCounts,
  Guild,
  Player,
  RecentGame,
  Status,
  Watchdog,
} from "@statsify/schemas";
import { Injectable } from "@nestjs/common";
import { type APIData, config } from "@statsify/util";
import {
  appendRequestAttribute,
  incrementRequestAttributes,
  isRetryableStatus,
  setRequestAttributes,
  setRequestError,
} from "@statsify/logger";

export const keepAliveAgent = new Agent({ keepAliveTimeout: 30_000 });

const HYPIXEL_API_URL = "https://api.hypixel.net/";
const hypixelApiKey = await config("hypixelApi.key");
const hypixelApiTimeout = await config("hypixelApi.timeout", { default: 5000 });

const recover = <F>(fallback: F) => (error: Error & { cause?: { status?: number } }) => {
  const status = error.cause?.status;

  setRequestError(error, {
    code: status,
    retryable: error.cause !== undefined && isRetryableStatus(status),
  });

  return fallback;
};

@Injectable()
export class HypixelService {
  private resources = new Map<string, APIData>();

  public shouldCache(expirey: number, cache: CacheLevel): boolean {
    return (
      cache !== CacheLevel.LIVE &&
      (cache === CacheLevel.CACHE_ONLY || Date.now() < expirey)
    );
  }

  public getPlayer(tag: string) {
    return this.request<APIData>("/player", { [tag.length > 16 ? "uuid" : "name"]: tag })
      .then((data) => {
        if (data.player) return new Player(data.player);
        return null;
      })
      .catch(recover(null));
  }

  public getGuild(tag: string, type: "name" | "id" | "player") {
    return this.request<APIData>("/guild", { [type]: tag })
      .then((data) => {
        if (data.guild) return new Guild(data.guild);
        return null;
      })
      .catch(recover(null));
  }

  public getRecentGames(uuid: string): Promise<RecentGame[]> {
    return this.request<APIData>("/recentgames", { uuid })
      .then((data) => {
        if (data.games) return data.games.map((game: APIData) => new RecentGame(game));
        return [];
      })
      .catch(recover([]));
  }

  public getStatus(uuid: string) {
    return this.request<APIData>("/status", { uuid })
      .then((data) => {
        if (data.session) return new Status(data.session);
        return null;
      })
      .catch(recover(null));
  }

  public getWatchdog() {
    return this.request<APIData>("/watchdogstats")
      .then((data) => new Watchdog(data))
      .catch(recover(null));
  }

  public getGameCounts() {
    return this.request<APIData>("/gamecounts")
      .then((data) => {
        if (data.games) return new GameCounts(data.games);
        return null;
      })
      .catch(recover(null));
  }

  public async getResources(resource: string, forceUpdate = false) {
    if (this.resources.has(resource) && !forceUpdate) return this.resources.get(resource);

    const resourceData = await this.request<APIData>(`/resources/${resource}`).catch(
      recover(null)
    );

    if (resourceData) this.resources.set(resource, resourceData);

    return this.resources.get(resource);
  }

  private async request<T>(url: string, params?: Record<string, string>): Promise<T> {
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

      if (!response.ok) {
        throw Object.assign(new Error(`Request failed with status code ${response.status}`), {
          status: response.status,
        });
      }

      const body = await response.json() as T;
      return body;
    } catch (err) {
      throw new Error(`Fetching ${url} failed with reason: ${(err as Error).message}`, {
        cause: err,
      });
    } finally {
      this.recordRequest(
        start,
        response?.status,
        response?.headers.get("ratelimit-remaining") ?? undefined
      );
    }
  }

  private recordRequest(start: number, status?: number, rateLimitRemaining?: string) {
    incrementRequestAttributes({
      "hypixel.request.count": 1,
      "hypixel.request.duration_ms": Math.round(performance.now() - start),
    });

    if (status === undefined) return;

    appendRequestAttribute("hypixel.response.status_codes", `${status}`, ",");

    if (rateLimitRemaining !== undefined)
      setRequestAttributes({ "hypixel.ratelimit.remaining": Number(rateLimitRemaining) });
  }
}
