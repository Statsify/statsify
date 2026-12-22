/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Agent, fetch } from "undici";
import { GameCounts, Guild, Player, RecentGame, Status, Watchdog } from "@statsify/schemas";
import type { APIData } from "@statsify/util";
import { config } from "@statsify/config";
import { CacheLevel, PlayerSearchBy, type GuildInput, type PlayerInput } from "@statsify/contract";
import { AsyncResult, Result } from "typescript-result";

export const keepAliveAgent = new Agent({ keepAliveTimeout: 30_000 });

const HYPIXEL_API_URL = "https://api.hypixel.net";
const hypixelApiKey = await config("hypixelApi.key");
const hypixelApiTimeout = await config("hypixelApi.timeout", { default: 5000 });

export class HypixelError extends Error {
  readonly status?: number;

  constructor(message: string, options?: { status?: number; cause?: unknown }) {
    super(message, { cause: options?.cause });
    this.name = new.target.name;
    this.status = options?.status;
  }
}

export class InvalidApiKeyError extends HypixelError {
  constructor(message = "Invalid Hypixel API key", cause?: unknown) {
    super(message, { status: 403, cause });
  }
}

export class RatelimitedError extends HypixelError {
  readonly retryAfterSeconds?: number;

  constructor(
    message = "Hypixel API rate limit exceeded",
    retryAfterSeconds?: number,
    cause?: unknown
  ) {
    super(message, { status: 429, cause });
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class PlayerLookedUpTooRecentlyError extends HypixelError {
  constructor(message = "Player was looked up too recently", cause?: unknown) {
    super(message, { status: 429, cause });
  }
}

export class HypixelApiError extends HypixelError {
  constructor(message: string, status?: number, cause?: unknown) {
    super(message, { status, cause });
  }
}

export class NetworkError extends HypixelError {
  constructor(message: string, cause?: unknown) {
    super(message, { cause });
  }
}

export class ParseError extends HypixelError {
  constructor(cause?: unknown) {
    super("Failed to parse Hypixel API Response", { cause });
  }
}

export type HypixelServiceError =
  | InvalidApiKeyError
  | RatelimitedError
  | PlayerLookedUpTooRecentlyError
  | HypixelApiError
  | NetworkError
  | ParseError;

interface HypixelResponse {
  success?: boolean;
  cause?: string;
  throttle?: boolean;
}

const resourcesCache = new Map<string, APIData>();

export function shouldCache(expiry: number, cache: CacheLevel): boolean {
  return cache !== CacheLevel.Live && (cache === CacheLevel.CacheOnly || Date.now() < expiry);
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  return Number.isFinite(seconds) ? seconds : undefined;
}

function mapHttpError(
  status: number,
  bodyText: string,
  retryAfter: string | null
): HypixelServiceError {
  const normalized = bodyText.toLowerCase();

  if (status === 403 || normalized.includes("invalid api key")) {
    return new InvalidApiKeyError(bodyText || "Invalid Hypixel API key");
  }

  if (status === 429) {
    if (normalized.includes("already looked up") || normalized.includes("too recently")) {
      return new PlayerLookedUpTooRecentlyError(bodyText || "Player was looked up too recently");
    }
    return new RatelimitedError(
      bodyText || "Hypixel API rate limit exceeded",
      parseRetryAfter(retryAfter)
    );
  }

  return new HypixelApiError(bodyText || `Request failed with status code ${status}`, status);
}

function fetchHypixel(
  path: `/${string}`,
  params?: Record<string, string>
): AsyncResult<APIData, HypixelServiceError> {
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
    ).mapError((err) => {
      if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
        return new NetworkError(`Request to ${path} timed out after ${hypixelApiTimeout}ms`, err);
      }
      return new NetworkError(`Network error while requesting ${path}`, err);
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      return Result.error(mapHttpError(response.status, text, response.headers.get("retry-after")));
    }

    const body = yield* Result.fromAsyncCatching(
      () => response.json() as Promise<APIData>,
      (error) => new ParseError(`Invalid JSON from ${path}`, error)
    );

    if (body.success === false) {
      const cause = body.cause ?? "Hypixel API returned success: false";
      if (cause.toLowerCase().includes("invalid api key")) {
        return Result.error(new InvalidApiKeyError(cause));
      }
      if (cause.toLowerCase().includes("throttle") || body.throttle) {
        return Result.error(new PlayerLookedUpTooRecentlyError(cause));
      }
      return Result.error(new HypixelApiError(cause));
    }

    return Result.ok(body);
  });
}

export function fetchPlayer(input: PlayerInput): AsyncResult<Player | null, HypixelServiceError> {
  const params = input.kind === PlayerSearchBy.Id ? { uuid: input.id } : { name: input.name };

  return fetchHypixel("/player", params).map((data) =>
    data.player ? new Player(data.player) : null
  );
}

export function fetchGuild(input: GuildInput): AsyncResult<Guild | null, HypixelServiceError> {
  const params = input.kind === PlayerSearchBy.Id ? { uuid: input.id } : { name: input.name };

  return fetchHypixel("/guild", params).map((data) => (data.guild ? new Guild(data.guild) : null));
}

export function fetchRecentGames(uuid: string): AsyncResult<RecentGame[], HypixelServiceError> {
  return fetchHypixel("/recentgames", { uuid }).map((data) =>
    data.games ? data.games.map((game) => new RecentGame(game)) : []
  );
}

export function fetchStatus(uuid: string): AsyncResult<Status | null, HypixelServiceError> {
  return fetchHypixel("/status", { uuid }).map((data) =>
    data.session ? new Status(data.session) : null
  );
}

export function fetchWatchdog(): AsyncResult<Watchdog, HypixelServiceError> {
  return fetchHypixel("/watchdogstats").map((data) => new Watchdog(data));
}

export function fetchGameCounts(): AsyncResult<GameCounts | null, HypixelServiceError> {
  return fetchHypixel("/gamecounts").map((data) =>
    data.games ? new GameCounts(data.games) : null
  );
}

export function fetchResources(
  resource: string,
  forceUpdate = false
): AsyncResult<APIData | null, HypixelServiceError> {
  if (resourcesCache.has(resource) && !forceUpdate) {
    return Result.ok(resourcesCache.get(resource) ?? null);
  }

  return fetchHypixel<APIData & HypixelResponse>(`/resources/${resource}`).map((data) => {
    resourcesCache.set(resource, data);
    return data;
  });
}
