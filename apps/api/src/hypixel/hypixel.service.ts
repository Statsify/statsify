/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { Agent, type Headers, fetch } from "undici";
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
import { Logger } from "@statsify/logger";
import { type APIData, config } from "@statsify/util";
import type {
  RawBazaar,
  RawBingoResource,
  RawElection,
  RawGarden,
  RawItemsResource,
  RawMuseum,
  RawPlayerBingo,
  RawProfile,
} from "@statsify/skyblock";

export const keepAliveAgent = new Agent({ keepAliveTimeout: 30_000 });

const HYPIXEL_API_URL = "https://api.hypixel.net/";
const hypixelApiKey = await config("hypixelApi.key");
const hypixelApiTimeout = await config("hypixelApi.timeout", { default: 5000 });

// A big co-op's profiles run to several MB, past the default timeout.
export const SKYBLOCK_TIMEOUT_MS = 10_000;

export class HypixelResponseError extends Error {
  readonly status: number;
  readonly headers: Headers;
  readonly body: unknown;

  constructor(status: number, headers: Headers, body: unknown) {
    super(`Request failed with status code ${status}`);
    this.status = status;
    this.headers = headers;
    this.body = body;
  }
}

export class HypixelUnavailableError extends Error {}

export class HypixelThrottledError extends HypixelUnavailableError {
  public constructor(
    public readonly retryAfter: number | undefined,
    global: boolean
  ) {
    super(global ? "Hypixel throttled every key" : "Hypixel throttled the key");
  }
}

function getErrorResponse(error: Error) {
  return error.cause instanceof HypixelResponseError ? error.cause : undefined;
}

function toSkyBlockError(error: Error) {
  const response = getErrorResponse(error);
  if (response?.status !== 429) {
    const message = `Hypixel did not answer (${String(error)})`;
    return new HypixelUnavailableError(message, { cause: error });
  }

  const reset = Number(response.headers.get("ratelimit-reset") ?? Number.NaN);
  const retryAfter = Number.isNaN(reset) ? undefined : reset * 1000;
  const global = (response.body as { global?: boolean } | undefined)?.global === true;
  return new HypixelThrottledError(retryAfter, global);
}

// Hypixel answers a profile with no Garden, or a player with no Bingo, with a 404.
const catchNotFound = <T>(request: Promise<T>) =>
  request.catch((error: Error) => {
    if (getErrorResponse(error)?.status === 404) return null;
    throw toSkyBlockError(error);
  });

@Injectable()
export class HypixelService {
  readonly #logger = new Logger("HypixelService");
  #resources = new Map<string, APIData>();

  shouldCache(expirey: number, cache: CacheLevel): boolean {
    return (
      cache !== CacheLevel.LIVE &&
      (cache === CacheLevel.CACHE_ONLY || Date.now() < expirey)
    );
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

  public async getSkyBlockProfiles(uuid: string) {
    const { profiles } = await this.getSkyBlock<{ profiles?: RawProfile[] | null }>(
      "/v2/skyblock/profiles",
      { params: { uuid } }
    );

    return profiles ?? null;
  }

  public getSkyBlockMuseum(profileId: string) {
    return this.getSkyBlock<RawMuseum>("/v2/skyblock/museum", {
      params: { profile: profileId },
    });
  }

  public getSkyBlockGarden(profileId: string) {
    const request = this.#request<{ garden: RawGarden }>(
      "/v2/skyblock/garden",
      { profile: profileId },
      { timeout: SKYBLOCK_TIMEOUT_MS }
    );

    return catchNotFound(request.then(({ garden }) => garden));
  }

  public getSkyBlockBingo(uuid: string) {
    const request = this.#request<RawPlayerBingo>(
      "/v2/skyblock/bingo",
      { uuid },
      { timeout: SKYBLOCK_TIMEOUT_MS }
    );

    return catchNotFound(request.then(({ events }): RawPlayerBingo => ({ events })));
  }

  public getSkyBlockBazaar() {
    return this.getSkyBlock<RawBazaar>("/v2/skyblock/bazaar", { keyless: true });
  }

  public getSkyBlockItems() {
    return this.getSkyBlock<RawItemsResource>("/v2/resources/skyblock/items", {
      keyless: true,
    });
  }

  public getSkyBlockElection() {
    return this.getSkyBlock<RawElection>("/v2/resources/skyblock/election", {
      keyless: true,
    });
  }

  public getSkyBlockBingoResource() {
    return this.getSkyBlock<RawBingoResource>("/v2/resources/skyblock/bingo", {
      keyless: true,
    });
  }

  private async getSkyBlock<T>(
    url: string,
    { params, keyless }: { params?: Record<string, string>; keyless?: boolean } = {}
  ) {
    try {
      return await this.#request<T>(url, params, { timeout: SKYBLOCK_TIMEOUT_MS, keyless });
    } catch (error) {
      throw toSkyBlockError(error as Error);
    }
  }

  async #request<T>(
    url: string,
    params?: Record<string, string>,
    { timeout, keyless }: { timeout?: number; keyless?: boolean } = {}
  ): Promise<T> {
    const transaction = Sentry.getCurrentHub().getScope()?.getTransaction();
    const requestUrl = new URL(url, HYPIXEL_API_URL);

    const child = transaction?.startChild({
      op: "http.client",
      description: `GET ${requestUrl}`,
    });

    requestUrl.search = new URLSearchParams(params).toString();

    try {
      const response = await fetch(requestUrl, {
        headers: keyless ? {} : { "API-Key": hypixelApiKey },
        dispatcher: keepAliveAgent,
        signal: AbortSignal.timeout(timeout ?? hypixelApiTimeout),
      });

      child?.setHttpStatus(response.status);
      child?.finish();

      if (!response.ok) {
        const body = await response.json().catch(() => undefined);
        throw new HypixelResponseError(response.status, response.headers, body);
      }

      const body = await response.json() as T;
      return body;
    } catch (err) {
      throw new Error(`Fetching ${url} failed with reason: ${(err as Error).message}`, {
        cause: err,
      });
    }
  }
}
