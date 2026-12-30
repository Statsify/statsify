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
import { rootLogger } from "../logger.ts";
import { secondsToMilliseconds } from "date-fns";

export const keepAliveAgent = new Agent({ keepAliveTimeout: 30_000 });

const HYPIXEL_API_URL = "https://api.hypixel.net/";
const hypixelApiKey = await config("hypixelApi.key");
const hypixelApiTimeout = await config("hypixelApi.timeout", { default: 5000 });

export const SKYBLOCK_TIMEOUT = 10_000;

const logger = rootLogger.child({ context: "HypixelService" });

class HypixelResponseError extends Error {
  readonly response: Response;

  constructor(response: Response) {
    super(`Request failed with status code ${response.status}`);
    this.response = response;
  }
}

export class HypixelUnavailableError extends Error {}

export class HypixelThrottledError extends HypixelUnavailableError {
  readonly retryAfter: number | undefined;

  constructor(retryAfter: number | undefined) {
    super("Hypixel throttled the request");
    this.retryAfter = retryAfter;
  }
}

// fetch rejects with a TypeError when it can't connect or the body is cut off.
function isOutage(cause: unknown) {
  if (cause instanceof HypixelResponseError) return cause.response.status >= 500;
  if (cause instanceof DOMException) return cause.name === "TimeoutError";

  return cause instanceof TypeError;
}

function toSkyBlockError(error: Error) {
  const { cause } = error;

  if (cause instanceof HypixelResponseError && cause.response.status === 429) {
    const reset = cause.response.headers.get("ratelimit-reset");
    return new HypixelThrottledError(
      reset === null ? undefined : secondsToMilliseconds(Number(reset))
    );
  }

  if (!isOutage(cause)) return error;

  return new HypixelUnavailableError(`Hypixel did not answer (${error.message})`, { cause: error });
}

// Hypixel answers a profile with no Garden, or a player with no Bingo, with a 404.
const catchNotFound = <T>(request: Promise<T>) =>
  request.catch((error: Error) => {
    const { cause } = error;
    if (cause instanceof HypixelResponseError && cause.response.status === 404) return null;
    throw error;
  });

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
      .catch((err) => {
        logger.error(err);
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
        logger.error(err);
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
        logger.error(err);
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
        logger.error(err);
        return null;
      });
  }

  getWatchdog() {
    return this.#request<APIData>("/watchdogstats")
      .then((data) => new Watchdog(data))
      .catch((err) => {
        logger.error(err);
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
        logger.error(err);
        return null;
      });
  }

  async getResources(resource: string, forceUpdate = false) {
    if (this.#resources.has(resource) && !forceUpdate) return this.#resources.get(resource);

    const resourceData = await this.#request<APIData>(`/resources/${resource}`).catch((err) => {
      logger.error(err);
      return null;
    });

    if (resourceData) this.#resources.set(resource, resourceData);

    return this.#resources.get(resource);
  }

  async getSkyBlockProfiles(uuid: string) {
    const { profiles } = await this.#getSkyBlock<{ profiles?: APIData[] | null }>(
      "/v2/skyblock/profiles",
      { params: { uuid } }
    );

    return profiles ?? null;
  }

  getSkyBlockMuseum(profileId: string) {
    return this.#getSkyBlock<APIData>("/v2/skyblock/museum", {
      params: { profile: profileId },
    });
  }

  getSkyBlockGarden(profileId: string) {
    const request = this.#getSkyBlock<{ garden: APIData }>("/v2/skyblock/garden", {
      params: { profile: profileId },
    });

    return catchNotFound(request.then(({ garden }) => garden));
  }

  getSkyBlockBingo(uuid: string) {
    const request = this.#getSkyBlock<APIData>("/v2/skyblock/bingo", { params: { uuid } });
    return catchNotFound(request.then(({ events }): APIData => ({ events })));
  }

  async getSkyBlockAuctions(uuid: string) {
    const { auctions } = await this.#getSkyBlock<{ auctions: APIData[] }>("/v2/skyblock/auction", {
      params: { player: uuid },
    });

    return auctions;
  }

  getSkyBlockBazaar() {
    return this.#getSkyBlock<APIData>("/v2/skyblock/bazaar", { keyless: true });
  }

  getSkyBlockItems() {
    return this.#getSkyBlock<APIData>("/v2/resources/skyblock/items", {
      keyless: true,
    });
  }

  getSkyBlockElection() {
    return this.#getSkyBlock<APIData>("/v2/resources/skyblock/election", {
      keyless: true,
    });
  }

  getSkyBlockBingoResource() {
    return this.#getSkyBlock<APIData>("/v2/resources/skyblock/bingo", {
      keyless: true,
    });
  }

  async #getSkyBlock<T>(
    url: string,
    { params, keyless }: { params?: Record<string, string>; keyless?: boolean } = {}
  ) {
    try {
      return await this.#request<T>(url, params, { timeout: SKYBLOCK_TIMEOUT, keyless });
    } catch (error) {
      throw toSkyBlockError(error as Error);
    }
  }

  async #request<T>(
    url: string,
    params?: Record<string, string>,
    { timeout, keyless }: { timeout?: number; keyless?: boolean } = {}
  ): Promise<T> {
    const requestUrl = new URL(url, HYPIXEL_API_URL);
    requestUrl.search = new URLSearchParams(params).toString();

    try {
      const response = await fetch(requestUrl, {
        headers: keyless ? {} : { "API-Key": hypixelApiKey },
        dispatcher: keepAliveAgent,
        signal: AbortSignal.timeout(timeout ?? hypixelApiTimeout),
      });

      if (!response.ok) throw new HypixelResponseError(response);

      const body = (await response.json()) as T;
      return body;
    } catch (err) {
      throw new Error(`Fetching ${url} failed with reason: ${(err as Error).message}`, {
        cause: err,
      });
    }
  }
}
