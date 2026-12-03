/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { Agent, type Headers, type Response, fetch } from "undici";
import { CacheLevel, HypixelUnavailableException } from "@statsify/api-client";
import {
  GameCounts,
  Guild,
  Player,
  RecentGame,
  Status,
  Watchdog,
} from "@statsify/schemas";
import { InjectRedis } from "#redis";
import { Injectable } from "@nestjs/common";
import { Logger } from "@statsify/logger";
import { type APIData, config } from "@statsify/util";
import type { Redis } from "ioredis";

export const keepAliveAgent = new Agent({ keepAliveTimeout: 30_000 });

const HYPIXEL_API_URL = "https://api.hypixel.net/";
const hypixelApiKey = await config("hypixelApi.key");
const hypixelApiTimeout = await config("hypixelApi.timeout", { default: 5000 });

const DEFAULT_RATE_LIMIT_SECONDS = 60;
const RATE_LIMIT_KEY = "hypixel:rate-limited";

const parseHeader = (value: string | null) => {
  if (value === null) return;
  const parsed = Math.trunc(Number(value));
  return Number.isNaN(parsed) ? undefined : parsed;
};

export class HypixelRequestError extends Error {
  readonly response: Response;

  constructor(response: Response) {
    super(`Request failed with status code ${response.status}`);
    this.response = response;
  }
}

// The request itself failed: no response, a timeout or an error status
const isRequestFailure = (err: any) =>
  err.cause instanceof HypixelRequestError ||
  err.cause instanceof TypeError ||
  err.cause?.name === "TimeoutError";

@Injectable()
export class HypixelService {
  readonly #logger = new Logger("HypixelService");
  #resources = new Map<string, APIData>();
  readonly #redis: Redis;

  constructor(@InjectRedis() redis: Redis) {
    this.#redis = redis;
  }

  shouldCache(expirey: number, cache: CacheLevel): boolean {
    return (
      cache !== CacheLevel.LIVE &&
      (cache === CacheLevel.CACHE_ONLY || Date.now() < expirey)
    );
  }

  // Not by name: Hypixel answers a name looked up again soon after with a 429
  getPlayer(uuid: string) {
    return this.#request<APIData>("/player", { uuid })
      .then((data) => {
        if (data.player) return new Player(data.player);
        return null;
      })
      .catch((err) => this.#handleFailure(err, null));
  }

  getGuild(tag: string, type: "name" | "id" | "player") {
    return this.#request<APIData>("/guild", { [type]: tag })
      .then((data) => {
        if (data.guild) return new Guild(data.guild);
        return null;
      })
      .catch((err) => this.#handleFailure(err, null));
  }

  getRecentGames(uuid: string): Promise<RecentGame[]> {
    return this.#request<APIData>("/recentgames", { uuid })
      .then((data) => {
        if (data.games) return data.games.map((game: APIData) => new RecentGame(game));
        return [];
      })
      .catch((err) => this.#handleFailure(err, []));
  }

  getStatus(uuid: string) {
    return this.#request<APIData>("/status", { uuid })
      .then((data) => {
        if (data.session) return new Status(data.session);
        return null;
      })
      .catch((err) => this.#handleFailure(err, null));
  }

  getWatchdog() {
    return this.#request<APIData>("/watchdogstats")
      .then((data) => new Watchdog(data))
      .catch((err) => {
        if (!(err instanceof HypixelUnavailableException)) this.#logger.error(err);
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
        if (!(err instanceof HypixelUnavailableException)) this.#logger.error(err);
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

  #handleFailure<T>(err: any, notFound: T): T {
    if (!isRequestFailure(err)) throw err;

    this.#logger.error(err);

    // Hypixel rejecting the input means there is nothing to find
    const status = err.cause?.response?.status;
    if (status === 400 || status === 422) return notFound;

    throw new HypixelUnavailableException();
  }

  async #startRateLimit(headers: Headers) {
    const resetSeconds =
      parseHeader(headers.get("ratelimit-reset")) ??
      parseHeader(headers.get("retry-after")) ??
      DEFAULT_RATE_LIMIT_SECONDS;

    const seconds = Math.max(1, resetSeconds);

    const started = await this.#redis.set(RATE_LIMIT_KEY, 1, "PX", seconds * 1000, "NX");
    if (started) this.#logger.warn(`Hypixel is rate limiting requests for the next ${seconds} seconds`);

    return seconds;
  }

  async #request<T>(url: string, params?: Record<string, string>): Promise<T> {
    const isKeyed = !url.startsWith("/resources/");
    const pausedMs = isKeyed ? await this.#redis.pttl(RATE_LIMIT_KEY) : 0;

    if (pausedMs > 0) {
      throw new HypixelUnavailableException(Math.ceil(pausedMs / 1000));
    }

    return this.#fetch<T>(url, isKeyed, params);
  }

  async #fetch<T>(url: string, isKeyed: boolean, params?: Record<string, string>): Promise<T> {
    const transaction = Sentry.getCurrentHub().getScope()?.getTransaction();
    const requestUrl = new URL(url, HYPIXEL_API_URL);

    const child = transaction?.startChild({
      op: "http.client",
      description: `GET ${requestUrl}`,
    });

    requestUrl.search = new URLSearchParams(params).toString();

    let response: Response;
    let body: T;

    try {
      response = await fetch(requestUrl, {
        headers: { "API-Key": hypixelApiKey },
        dispatcher: keepAliveAgent,
        signal: AbortSignal.timeout(hypixelApiTimeout),
      });

      child?.setHttpStatus(response.status);
      child?.finish();

      if (!response.ok) throw new HypixelRequestError(response);

      body = await response.json() as T;
    } catch (err) {
      const outOfRequests =
        err instanceof HypixelRequestError &&
        err.response.status === 429 &&
        (parseHeader(err.response.headers.get("ratelimit-remaining")) ?? 0) === 0;

      if (isKeyed && outOfRequests) {
        throw new HypixelUnavailableException(await this.#startRateLimit(err.response.headers));
      }

      throw new Error(`Fetching ${url} failed with reason: ${(err as Error).message}`, {
        cause: err,
      });
    }

    if (isKeyed && parseHeader(response.headers.get("ratelimit-remaining")) === 0) {
      await this.#startRateLimit(response.headers);
    }

    return body;
  }
}
