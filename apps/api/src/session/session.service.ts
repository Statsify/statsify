/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import "../typegoose.ts";
import {
  CacheLevel,
  PlayerNotFoundException,
  SessionNotFoundException,
} from "@statsify/api-client";
import { ORPCError } from "@orpc/server";
import { Player, User, createHistoricalPlayer, deserialize, serialize } from "@statsify/schemas";
import { flatten } from "@statsify/util";
import { getModelForClass } from "@typegoose/typegoose";
import { getPlayer } from "#player";

class Session extends Player {}

const sessionModel = getModelForClass(Session, { schemaOptions: { collection: "session" } });
const userModel = getModelForClass(User);

export async function resetSession(tag: string) {
  const player = await getPlayer(tag, CacheLevel.LIVE);
  if (!player) throw new PlayerNotFoundException();
  return startSession(player);
}

export async function getSession(tag: string, userUuid?: string): Promise<Player | null> {
  const player = await getPlayer(tag, CacheLevel.CACHE_ONLY, {
    uuid: true,
    displayName: true,
  });

  if (!player) throw new PlayerNotFoundException();

  let oldPlayer = (await sessionModel.findOne({ uuid: player.uuid }).lean().exec()) as Player;

  let isNew = false;

  if (!oldPlayer && userUuid !== player.uuid)
    throw new SessionNotFoundException(player.uuid, player.displayName);

  const newPlayer = await getPlayer(player.uuid, CacheLevel.LIVE);

  if (!newPlayer) throw new PlayerNotFoundException();

  if (oldPlayer) {
    oldPlayer = deserialize(Player, flatten(oldPlayer));
  } else {
    oldPlayer = await startSession(newPlayer);
    isNew = true;
  }

  const merged = createHistoricalPlayer(oldPlayer, newPlayer);

  merged.sessionReset = oldPlayer.sessionReset;
  merged.isNew = isNew;

  return merged;
}

export async function deleteSession(discordId: string) {
  const user = await userModel.findOne().where("id").equals(discordId).lean().exec();

  if (!user || !user.uuid) throw new ORPCError("UNAUTHORIZED");

  await sessionModel.deleteOne().where("uuid").equals(user.uuid).lean().exec();
}

async function startSession(player: Player) {
  const flatPlayer = flatten(player);
  flatPlayer.sessionReset = Math.round(Date.now() / 1000);

  const doc = serialize(Player, flatPlayer);

  await sessionModel.replaceOne({ uuid: doc.uuid }, doc, { upsert: true }).lean().exec();

  return deserialize(Player, flatPlayer);
}
