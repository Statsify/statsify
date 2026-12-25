/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Agent, Response } from "undici";
import { GameCounts, Guild, Player, RecentGame, Status, Watchdog } from "@statsify/schemas";
import type { APIData } from "@statsify/util";
import { config } from "@statsify/config";
import {
  CacheLevel,
  GuildSearchBy,
  PlayerSearchBy,
  type HydratedGuildInput,
  type PlayerInput,
} from "@statsify/contract";
import { err, ok, okAsync, ResultAsync } from "neverthrow";
import { fetchJson, TransportError } from "./fetch.ts";

export const keepAliveAgent = new Agent({ keepAliveTimeout: 30_000 });

const HYPIXEL_API_URL = "https://api.hypixel.net/v2";
const hypixelApiKey = await config("hypixelApi.key");
const hypixelApiTimeout = await config("hypixelApi.timeout", { default: 5000 });

export const HypixelErrorKind = {
  InvalidApiKey: "InvalidApiKey",
  Ratelimited: "Ratelimited",
  PlayerLookedUpTooRecently: "PlayerLookedUpTooRecently",
  NotFound: "NotFound",
  Undocumented: "Undocumented",
} as const;

export type HypixelErrorKind = (typeof HypixelErrorKind)[keyof typeof HypixelErrorKind];

export class HypixelError extends Error {
  kind: HypixelErrorKind;
  status: number;

  constructor(kind: HypixelErrorKind, status: number, message: string, options?: ErrorOptions) {
    super(message, options);
    this.kind = kind;
    this.status = status;
  }

  static invalidApiKey(status: number) {
    return new HypixelError(HypixelErrorKind.InvalidApiKey, status, "Invalid API Key");
  }

  static ratelimited(status: number) {
    return new HypixelError(HypixelErrorKind.Ratelimited, status, "API Key Ratelimited");
  }

  static playerLookedUpTooRecently(status: number) {
    return new HypixelError(
      HypixelErrorKind.PlayerLookedUpTooRecently,
      status,
      "Player searched too recently"
    );
  }

  static notFound() {
    return new HypixelError(HypixelErrorKind.NotFound, 404, "Resource not found");
  }
}

export function shouldCache(expiry: number, cache: CacheLevel): boolean {
  return cache !== CacheLevel.Live && (cache === CacheLevel.CacheOnly || Date.now() < expiry);
}

const PLAYER_LOOKED_UP_TOO_RECENTLY_CAUSE = "You have already lookedup this name recently";

async function mapHttpError(response: Response): Promise<HypixelError> {
  switch (response.status) {
    case 403:
      return HypixelError.invalidApiKey(response.status);
    case 429: {
      const bodyText = await response.text().catch(() => "");

      if (bodyText.includes(PLAYER_LOOKED_UP_TOO_RECENTLY_CAUSE)) {
        return HypixelError.playerLookedUpTooRecently(response.status);
      }

      return HypixelError.ratelimited(response.status);
    }
    default: {
      const bodyText = await response.text().catch(() => "");
      return new HypixelError(HypixelErrorKind.Undocumented, response.status, bodyText);
    }
  }
}

function fetchHypixel(
  path: `/${string}`,
  params?: Record<string, string>
): ResultAsync<APIData, HypixelError | TransportError> {
  const url = new URL(path, HYPIXEL_API_URL);
  if (params) {
    url.search = new URLSearchParams(params).toString();
  }

  return fetchJson(url, {
    headers: { "API-Key": hypixelApiKey },
    dispatcher: keepAliveAgent,
    signal: AbortSignal.timeout(hypixelApiTimeout),
    mapHttpError,
  });
}

export function fetchPlayer(
  input: PlayerInput
): ResultAsync<Player, HypixelError | TransportError> {
  return fetchHypixel(
    "/player",
    input.kind === PlayerSearchBy.Id ? { uuid: input.id } : { name: input.name }
  ).andThen((data) => (data.player ? ok(new Player(data.player)) : err(HypixelError.notFound())));
}

export function fetchGuild(
  input: HydratedGuildInput
): ResultAsync<Guild, HypixelError | TransportError> {
  let params;

  switch (input.kind) {
    case GuildSearchBy.Id:
      params = { id: input.id };
      break;
    case GuildSearchBy.Name:
      params = { name: input.name };
      break;
    case GuildSearchBy.Player:
      params = { player: input.uuid };
      break;
  }

  return fetchHypixel("/guild", params).andThen((data) =>
    data.guild ? ok(new Guild(data.guild)) : err(HypixelError.notFound())
  );
}

export function fetchRecentGames(
  uuid: string
): ResultAsync<RecentGame[], HypixelError | TransportError> {
  return fetchHypixel("/recentgames", { uuid }).map((data) =>
    data.games ? data.games.map((game: APIData) => new RecentGame(game)) : []
  );
}

export function fetchStatus(uuid: string): ResultAsync<Status, HypixelError | TransportError> {
  return fetchHypixel("/status", { uuid }).andThen((data) =>
    data.session ? ok(new Status(data.session)) : err(HypixelError.notFound())
  );
}

export function fetchWatchdog(): ResultAsync<Watchdog, HypixelError | TransportError> {
  return fetchHypixel("/watchdogstats").map((data) => new Watchdog(data));
}

export function fetchGameCounts(): ResultAsync<GameCounts, HypixelError | TransportError> {
  return fetchHypixel("/gamecounts").andThen((data) =>
    data.games ? ok(new GameCounts(data.games)) : err(HypixelError.notFound())
  );
}

const resourcesCache = new Map<string, APIData>();

export function fetchResources(
  resource: string,
  forceUpdate = false
): ResultAsync<APIData, HypixelError | TransportError> {
  if (resourcesCache.has(resource) && !forceUpdate) {
    return okAsync(resourcesCache.get(resource)!);
  }

  return fetchHypixel(`/resources/${resource}`).map((data) => {
    resourcesCache.set(resource, data);
    return data;
  });
}
