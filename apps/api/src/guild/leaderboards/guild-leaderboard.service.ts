/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import "../../typegoose.ts";
import { GUILD_ID_REGEX, GuildNotFoundException } from "@statsify/api-client";
import { Guild } from "@statsify/schemas";
import {
  type LeaderboardAdditionalStats,
  type LeaderboardInput,
  getLeaderboard,
  getLeaderboardRankings,
} from "#leaderboards";
import { flatten } from "@statsify/util";
import { getModelForClass } from "@typegoose/typegoose";

const guildModel = getModelForClass(Guild);

export async function getGuildLeaderboard({
  guild,
  ...input
}: LeaderboardInput & { guild?: string | null }) {
  if (guild) input.position = await findGuildRank(guild, input.field);
  return getLeaderboard(Guild, input, getAdditionalStats);
}

async function findGuildRank(input: string, field: string): Promise<number> {
  if (!GUILD_ID_REGEX.test(input)) {
    const guild = await guildModel
      .findOne()
      .where("nameToLower")
      .equals(input.toLowerCase())
      .select({ id: true })
      .lean()
      .exec();

    if (!guild) throw new GuildNotFoundException();
    input = guild.id;
  }

  const ranking = await getLeaderboardRankings(Guild, [field], input);

  const rank = ranking?.[0]?.rank;
  if (!rank) throw new GuildNotFoundException();

  return rank;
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

  selector.id = true;
  selector.nameFormatted = true;

  const guilds = await guildModel
    .find({ id: { $in: ids } })
    .select(selector)
    .lean()
    .exec();

  return new Map(
    guilds.map((guild) => {
      const additionalStats = flatten(guild) as LeaderboardAdditionalStats;
      additionalStats.name = additionalStats.nameFormatted;

      return [guild.id, additionalStats];
    })
  );
}
