/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { GuildSchema } from "@statsify/schemas";
import { LeaderboardQuery } from "@statsify/api-client";
import { authed } from "../orpc.ts";

export const guildRouter = authed.guild.router({
  get: authed.guild.get.handler(async ({ input: { guild: tag, type, cache }, context }) => {
    const guild = await context.guildService.get(tag, type, cache);

    return {
      success: !!guild,
      guild,
    };
  }),

  leaderboard: authed.guild.leaderboard.handler(
    ({ input: { field, page, guild, position, value }, context }) => {
      let input: number | string;
      let type: LeaderboardQuery;

      if (guild) {
        input = guild;
        type = LeaderboardQuery.INPUT;
      } else if (position) {
        input = position;
        type = LeaderboardQuery.POSITION;
      } else if (value !== undefined) {
        input = value;
        type = LeaderboardQuery.VALUE;
      } else {
        input = page;
        type = LeaderboardQuery.PAGE;
      }

      return context.guildLeaderboardService.getLeaderboard(GuildSchema, field, input, type);
    }
  ),

  rankings: authed.guild.rankings.handler(({ input: { fields, id }, context }) =>
    context.guildLeaderboardService.getLeaderboardRankings(GuildSchema, fields, id)
  ),
});
