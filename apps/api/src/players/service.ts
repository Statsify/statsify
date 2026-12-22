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
  PlayerNotFoundError,
  PlayerSearchBy,
  PlayerStatusNotFoundError,
  type PlayerInput,
} from "@statsify/contract";
import { all } from "better-all";
import { addPlayerSuggestion, deletePlayerSuggestion } from "../search/service.ts";
import type { AppContext } from "../orpc.ts";
import { Result } from "typescript-result";
import { fetchPlayer } from "../hypixel.ts";
import { addLeaderboards } from "../leaderboards/leaderboard.service.ts";

export async function getPlayer(
  ctx: AppContext,
  input: PlayerInput,
  cacheLevel: CacheLevel,
  selector?: Record<string, boolean>
): Promise<Result<Player, PlayerNotFoundError>> {
  // ensure we have all the necessary data to replace the player document if we don't do a cache only request
  if (selector && Object.keys(selector).length > 0) {
    selector.uuid = true;
    selector.username = true;
    selector.guildId = true;
    selector.sessionReset = true;
    selector.expiresAt = true;
  }

  const mongoPlayer = await getCachedPlayer(ctx, input, selector);

  if (mongoPlayer && this.#hypixelService.shouldCache(mongoPlayer.expiresAt, cacheLevel)) {
    return Result.ok(deserialize(Player, mongoPlayer));
  }

  const playerResult = await fetchPlayer(mongoPlayer?.uuid ?? tag);
  playerResult.andThen;

  if (player) {
    player.expiresAt = Date.now() + 120_000;
    player.sessionReset = mongoPlayer?.sessionReset;
    player.guildId = mongoPlayer?.guildId;

    if (mongoPlayer && mongoPlayer.username !== player.username)
      await deletePlayerSuggestion(ctx, mongoPlayer.username);

    const flatPlayer = await savePlayer(ctx, player, true);

    flatPlayer.isNew = !mongoPlayer;

    return Result.ok(deserialize(Player, flatPlayer));
  } else if (mongoPlayer) {
    return Result.ok(deserialize(Player, mongoPlayer));
  }

  return Result.error(new PlayerNotFoundError());
}

export async function updatePlayer(ctx: AppContext, data: APIData) {
  const player = new Player(data);

  const mongoPlayer = await getCachedPlayer(
    ctx,
    { kind: PlayerSearchBy.Id, id: player.uuid },
    {
      username: true,
      guildId: true,
    }
  );

  if (mongoPlayer && mongoPlayer.username !== player.username)
    await deletePlayerSuggestion(ctx, mongoPlayer.username);

  player.guildId = mongoPlayer?.guildId;
  player.expiresAt = Date.now() + 120_000;

  return savePlayer(ctx, player, false);
}

export async function getStatus(ctx: AppContext, input: PlayerInput) {
  const { player, recentGames, status } = await all({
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
        return Result.ok(input.id);
      } else {
        const playerResult = await this.$.player;
        return playerResult.map((player) => player.uuid);
      }
    },
    async status() {
      const idResult = await this.$.id;
      return idResult.map((id) => this.#hypixelService.getStatus(id) as Promise<Status>);
    },
    async recentGames() {
      return this.#hypixelService.getRecentGames(await this.$.id);
    },
  });

  if (!status)
    return Result.error(
      new PlayerStatusNotFoundError({
        data: {
          player: {
            uuid: player.uuid,
            displayName: player.displayName,
          },
        },
      })
    );

  status.displayName = player.displayName;
  status.prefixName = player.prefixName;
  status.uuid = player.uuid;
  status.actions = player.status;
  status.recentGames = recentGames;

  return Result.ok(status);
}

/**
 *
 * @param tag UUID or Username of the player
 * @description Deletes a player from mongo and redis
 */
export async function deletePlayer(ctx: AppContext, input: PlayerInput) {
  const player = await getCachedPlayer(ctx, input, {});

  if (!player) return Result.error(new PlayerNotFoundError());

  await Promise.all([
    ctx.players.deleteOne({ uuid: player.uuid }).exec(),
    deletePlayerSuggestion(ctx, player.username),
    addLeaderboards(ctx, Player, player, "uuid", true),
  ]);

  return Result.ok();
}

async function savePlayer(ctx: AppContext, player: Player, registerAutocomplete: boolean) {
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
