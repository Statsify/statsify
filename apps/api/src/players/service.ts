/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type APIData, type Flatten, flatten } from "@statsify/util";
import { Player, Status, deserialize, serialize } from "@statsify/schemas";
import {
  CacheLevel,
  HypixelUnavailableError,
  PlayerNotFoundError,
  PlayerSearchBy,
  PlayerStatusNotFoundError,
  type PlayerInput,
} from "@statsify/contract";
import { all } from "better-all";
import { addPlayerSuggestion, deletePlayerSuggestion } from "../search/service.ts";
import type { AppContext } from "../orpc.ts";
import { err, ok, Result, safeTry } from "neverthrow";
import {
  fetchPlayer,
  fetchRecentGames,
  fetchStatus,
  HypixelError,
  HypixelErrorKind,
  shouldCache,
} from "../hypixel.ts";
import { addLeaderboards } from "../leaderboards/leaderboard.service.ts";
import { TransportError } from "../fetch.ts";

export const PLAYER_CACHE_TIME = 120_000;

function choosePlayerFetchInput(
  input: PlayerInput,
  cachedPlayer: Flatten<Player> | undefined
): PlayerInput {
  if (input.kind === PlayerSearchBy.Id || !cachedPlayer) return input;
  // TODO: sometimes lookup by username in case name changes
  return { kind: PlayerSearchBy.Id, id: cachedPlayer.uuid };
}

export async function getPlayer(
  ctx: AppContext,
  input: PlayerInput,
  cacheLevel: CacheLevel,
  selector?: Record<string, boolean>
): Promise<Result<Player, PlayerNotFoundError | HypixelUnavailableError>> {
  // ensure we have all the necessary data to replace the player document if we don't do a cache only request
  if (selector && Object.keys(selector).length > 0) {
    selector.uuid = true;
    selector.username = true;
    selector.guildId = true;
    selector.sessionReset = true;
    selector.expiresAt = true;
  }

  const cachedPlayer = await getCachedPlayer(ctx, input, selector);

  if (cachedPlayer && shouldCache(cachedPlayer.expiresAt, cacheLevel)) {
    return ok(deserialize(Player, cachedPlayer));
  }

  const playerResult = await fetchPlayer(choosePlayerFetchInput(input, cachedPlayer));

  if (playerResult.isErr()) {
    return playerResult.orElse((error) => {
      if (error.kind === HypixelErrorKind.NotFound) return err(new PlayerNotFoundError());
      if (!cachedPlayer) return err(new HypixelUnavailableError({ cause: error }));
      return ok(deserialize(Player, cachedPlayer));
    });
  }

  const player = playerResult.value;

  player.expiresAt = Date.now() + 120_000;
  player.sessionReset = cachedPlayer?.sessionReset;
  player.guildId = cachedPlayer?.guildId;

  const hasNameChanged = cachedPlayer && cachedPlayer.username !== player.username;

  const [flatPlayer] = await Promise.all([
    savePlayer(ctx, player, true),
    hasNameChanged ? deletePlayerSuggestion(ctx, cachedPlayer.username) : Promise.resolve(),
  ]);

  flatPlayer.isNew = !cachedPlayer;

  return ok(deserialize(Player, flatPlayer));
}

export async function updatePlayer(ctx: AppContext, data: APIData): Promise<void> {
  const player = new Player(data);

  const mongoPlayer = await getCachedPlayer(
    ctx,
    { kind: PlayerSearchBy.Id, id: player.uuid },
    { username: true, guildId: true }
  );

  if (mongoPlayer && mongoPlayer.username !== player.username)
    await deletePlayerSuggestion(ctx, mongoPlayer.username);

  player.guildId = mongoPlayer?.guildId;
  player.expiresAt = Date.now() + PLAYER_CACHE_TIME;

  await savePlayer(ctx, player, false);
}

export async function getStatus(
  ctx: AppContext,
  input: PlayerInput
): Promise<
  Result<Status, PlayerNotFoundError | PlayerStatusNotFoundError | HypixelUnavailableError>
> {
  const {
    player: playerResult,
    recentGames: recentGamesResult,
    status: statusResult,
  } = await all({
    player() {
      return getPlayer(ctx, input, CacheLevel.Cache, {
        uuid: true,
        displayName: true,
        prefixName: true,
        status: true,
      });
    },
    async id() {
      if (input.kind === PlayerSearchBy.Id) {
        return ok(input.id);
      }

      const playerResult = await this.$.player;
      return playerResult.map((player) => player.uuid);
    },
    async status() {
      const idResult = await this.$.id;
      return idResult.asyncAndThen((id) => fetchStatus(id));
    },
    async recentGames() {
      const idResult = await this.$.id;
      return idResult.asyncAndThen((id) => fetchRecentGames(id));
    },
  });

  return safeTry(async function* () {
    const player = yield* playerResult;
    const status = yield* statusResult.mapErr((error) => {
      if (error instanceof HypixelError || error instanceof TransportError) {
        if (error.kind !== HypixelErrorKind.NotFound)
          return new HypixelUnavailableError({ cause: error });

        return new PlayerStatusNotFoundError({
          data: {
            player: {
              uuid: player.uuid,
              displayName: player.displayName,
            },
          },
        });
      }

      return error;
    });

    const recentGames = recentGamesResult.unwrapOr([]);

    status.displayName = player.displayName;
    status.prefixName = player.prefixName;
    status.uuid = player.uuid;
    status.actions = player.status;
    status.recentGames = recentGames;

    return ok(status);
  });
}

/**
 *
 * @param tag UUID or Username of the player
 * @description Deletes a player from mongo and redis
 */
export async function deletePlayer(
  ctx: AppContext,
  input: PlayerInput
): Promise<Result<void, PlayerNotFoundError>> {
  const player = await getCachedPlayer(ctx, input);

  if (!player) return err(new PlayerNotFoundError());

  await Promise.all([
    ctx.players.deleteOne({ uuid: player.uuid }).exec(),
    deletePlayerSuggestion(ctx, player.username),
    addLeaderboards(ctx, Player, player, "uuid", true),
  ]);

  return ok();
}

async function savePlayer(
  ctx: AppContext,
  player: Player,
  registerAutocomplete: boolean
): Promise<Flatten<Player>> {
  const flatPlayer = flatten(player);
  const serializedPlayer = serialize<Player>(Player, flatPlayer);

  await Promise.all([
    ctx.players.replaceOne({ uuid: player.uuid }, serializedPlayer, { upsert: true }).exec(),
    addLeaderboards(ctx, Player, flatPlayer, "uuid", false),
    registerAutocomplete ? addPlayerSuggestion(ctx, player.username) : Promise.resolve(),
  ]);

  return flatPlayer;
}

function playerFilters(input: PlayerInput) {
  switch (input.kind) {
    case PlayerSearchBy.Id:
      return { uuid: input.id };
    case PlayerSearchBy.Name:
      return { usernameToLower: input.name.toLowerCase() };
  }
}

async function getCachedPlayer(
  ctx: AppContext,
  input: PlayerInput,
  selector: Record<string, boolean> = {}
): Promise<Flatten<Player> | undefined> {
  const mongoPlayer: Player | null = await ctx.players
    .findOne(playerFilters(input))
    .select(selector)
    .lean()
    .exec();

  if (!mongoPlayer) return undefined;

  mongoPlayer.cached = true;

  return flatten(mongoPlayer);
}
