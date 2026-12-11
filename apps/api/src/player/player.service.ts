/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import "../typegoose.ts";
import { type APIData, type Flatten, flatten } from "@statsify/util";
import { CacheLevel, PlayerNotFoundException, StatusNotFoundException } from "@statsify/api-client";
import { Player, deserialize, serialize } from "@statsify/schemas";
import {
  type RedisPlayer,
  addPlayerSuggestion,
  deletePlayerSuggestion,
} from "./search/player-search.service.ts";
import { addLeaderboards, getLeaderboardRange } from "#leaderboards";
import { getHypixelPlayer, getHypixelStatus, getRecentGames, shouldCache } from "#hypixel";
import { getModelForClass } from "@typegoose/typegoose";

const playerModel = getModelForClass(Player);

/**
 *
 * @param tag UUID or username
 * @param cacheLevel What type of data to return (cached/live)
 * @param selector (optional) A mongo selector to select specific fields
 */
export async function getPlayer(
  tag: string,
  cacheLevel: CacheLevel,
  selector?: Record<string, boolean>
): Promise<Player | null> {
  // ensure we have all the necessary data to replace the player document if we don't do a cache only request
  if (selector && Object.keys(selector).length > 0) {
    selector.uuid = true;
    selector.username = true;
    selector.guildId = true;
    selector.sessionReset = true;
    selector.expiresAt = true;
  }

  const mongoPlayer = await findPlayerDocument(tag, selector);

  if (mongoPlayer && shouldCache(mongoPlayer.expiresAt, cacheLevel)) {
    return deserialize(Player, mongoPlayer);
  }

  const player = await getHypixelPlayer(mongoPlayer?.uuid ?? tag);

  if (player) {
    player.expiresAt = Date.now() + 120_000;
    player.sessionReset = mongoPlayer?.sessionReset;
    player.guildId = mongoPlayer?.guildId;

    if (mongoPlayer && mongoPlayer.username !== player.username)
      await deletePlayerSuggestion(mongoPlayer.username);

    const flatPlayer = await savePlayer(player, { registerAutocomplete: true });

    flatPlayer.isNew = !mongoPlayer;

    return deserialize(Player, flatPlayer);
  } else if (mongoPlayer) {
    return deserialize(Player, mongoPlayer);
  }

  return null;
}

export async function updatePlayer(data: APIData) {
  const player = new Player(data);

  const mongoPlayer = await findPlayerDocument(player.uuid, {
    username: true,
    guildId: true,
  });

  if (mongoPlayer && mongoPlayer.username !== player.username)
    await deletePlayerSuggestion(mongoPlayer.username);

  player.guildId = mongoPlayer?.guildId;
  player.expiresAt = Date.now() + 120_000;

  return savePlayer(player, { registerAutocomplete: false });
}

export function getPlayers(start: number, end: number) {
  return getLeaderboardRange(Player, "stats.general.networkExp", start, end);
}

export async function getPlayerStatus(tag: string) {
  const player = await getPlayer(tag, CacheLevel.CACHE, {
    uuid: true,
    displayName: true,
    prefixName: true,
    status: true,
  });

  if (!player) throw new PlayerNotFoundException();

  const [status, games] = await Promise.all([
    getHypixelStatus(player.uuid),
    getRecentGames(player.uuid),
  ]);

  if (!status) throw new StatusNotFoundException(player);

  status.displayName = player.displayName;
  status.prefixName = player.prefixName;
  status.uuid = player.uuid;
  status.actions = player.status;
  status.recentGames = games;

  return status;
}

/**
 *
 * @param tag UUID or Username of the player
 * @description Deletes a player from mongo and redis
 */
export async function deletePlayer(tag: string) {
  const player = await findPlayerDocument(tag, {});

  if (!player) return false;

  await Promise.all([
    playerModel.deleteOne({ uuid: player.uuid }).exec(),
    deletePlayerSuggestion(player.username),
    addLeaderboards(Player, player, "uuid", { remove: true }),
  ]);

  return true;
}

async function savePlayer(
  player: Player,
  { registerAutocomplete }: { registerAutocomplete: boolean }
) {
  // Serialize and flatten the player
  const flatPlayer = flatten(player);
  const serializedPlayer = serialize<Player>(Player, flatPlayer);

  const promises = [
    playerModel.replaceOne({ uuid: player.uuid }, serializedPlayer, { upsert: true }).exec(),
    addLeaderboards(Player, flatPlayer, "uuid"),
  ];

  if (registerAutocomplete) promises.push(addPlayerSuggestion(flatPlayer as RedisPlayer));

  await Promise.all(promises);
  return flatPlayer;
}

async function findPlayerDocument(
  tag: string,
  selector: Record<string, boolean> = {}
): Promise<Flatten<Player> | null> {
  const type = tag.length > 16 ? "uuid" : "usernameToLower";

  const mongoPlayer: Player | null = await playerModel
    .findOne()
    .where(type)
    .equals(tag.replaceAll("-", "").toLowerCase())
    .select(selector)
    .lean()
    .exec();

  if (!mongoPlayer) return null;

  mongoPlayer.cached = true;

  return flatten(mongoPlayer);
}
