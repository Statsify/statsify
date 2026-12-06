/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Guild } from "@statsify/schemas";
import { LeaderboardQuery } from "@statsify/api-client";
import { os } from "../orpc.ts";

export const guildRouter = os.guild.router({
  get: os.guild.get.handler(async ({ input: { guild: tag, type, cache }, context }) => {
    const guild = await context.guildService.get(tag, type, cache);

    return {
      success: !!guild,
      guild,
    };
  }),

  leaderboard: os.guild.leaderboard.handler(
    ({ input: { field, page, guild, position }, context }) => {
      let input: number | string;
      let type: LeaderboardQuery;

      if (guild) {
        input = guild;
        type = LeaderboardQuery.INPUT;
      } else if (position) {
        input = position;
        type = LeaderboardQuery.POSITION;
      } else {
        input = page;
        type = LeaderboardQuery.PAGE;
      }

      return context.guildLeaderboardService.getLeaderboard(Guild, field, input, type);
    }
  ),

  rankings: os.guild.rankings.handler(({ input: { fields, id }, context }) =>
    context.guildLeaderboardService.getLeaderboardRankings(Guild, fields, id)
  ),
});
