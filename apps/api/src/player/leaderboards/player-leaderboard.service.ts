/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import "../../typegoose.ts";
import { CacheLevel, PlayerNotFoundException } from "@statsify/api-client";
import {
  type LeaderboardAdditionalStats,
  type LeaderboardInput,
  getLeaderboard,
  getLeaderboardRankings,
} from "#leaderboards";
import { Player } from "@statsify/schemas";
import { flatten } from "@statsify/util";
import { getModelForClass } from "@typegoose/typegoose";
import { getPlayer } from "../player.service.ts";

const playerModel = getModelForClass(Player);

export async function getPlayerLeaderboard({
  player,
  ...input
}: LeaderboardInput & { player?: string | null }) {
  if (player) input.position = await findPlayerRank(player, input.field);
  return getLeaderboard(Player, input, getAdditionalStats);
}

async function findPlayerRank(input: string, field: string): Promise<number> {
  if (input.length <= 16) {
    const player = await getPlayer(input, CacheLevel.CACHE_ONLY, {
      uuid: true,
    });

    if (!player) throw new PlayerNotFoundException();
    input = player.uuid;
  }

  const ranking = await getLeaderboardRankings(Player, [field], input);

  if (!ranking || !ranking[0] || !ranking[0].rank) throw new PlayerNotFoundException();

  return ranking[0].rank;
}

async function getAdditionalStats(
  ids: string[],
  fields: string[]
): Promise<Map<string, LeaderboardAdditionalStats>> {
  const selector = fields.reduce(
    (acc, key) => {
      acc[key] = true;
      return acc;
    },
    {} as Record<string, boolean>
  );

  selector.displayName = true;
  selector.uuid = true;

  const players = await playerModel
    .find({ uuid: { $in: ids } })
    .select(selector)
    .lean()
    .exec();

  return new Map(
    players.map((player) => {
      const additionalStats = flatten(player) as LeaderboardAdditionalStats;
      additionalStats.name = additionalStats.displayName;

      return [player.uuid, additionalStats];
    })
  );
}
