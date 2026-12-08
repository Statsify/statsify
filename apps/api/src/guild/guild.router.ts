/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  CacheLevel,
  GUILD_ID_REGEX,
  GuildNotFoundException,
  GuildQuery,
} from "@statsify/api-client";
import { Guild } from "@statsify/schemas";
import { authed } from "../orpc.ts";
import { toLeaderboardQuery } from "#leaderboards";

export const guildRouter = authed.guild.router({
  get: authed.guild.get.handler(async ({ input: { guild: tag, type, cache }, context }) => {
    const guild = await context.guildService.get(tag, type, cache);

    return {
      success: !!guild,
      guild,
    };
  }),

  leaderboard: authed.guild.leaderboard.handler(
    ({ input: { field, page, guild, position }, context }) => {
      const { input, type } = toLeaderboardQuery(guild, position, page);

      return context.guildLeaderboardService.getLeaderboard(Guild, field, input, type);
    }
  ),

  memberLeaderboard: authed.guild.memberLeaderboard.handler(
    async ({ input: { field, guild: tag, page, player, position }, context }) => {
      const { input, type } = toLeaderboardQuery(player, position, page);

      const guild = await context.guildService.get(
        tag,
        GUILD_ID_REGEX.test(tag) ? GuildQuery.ID : GuildQuery.NAME,
        CacheLevel.CACHE
      );

      if (!guild) throw new GuildNotFoundException();

      return context.playerLeaderboardService.getMemberLeaderboard(guild, field, input, type);
    }
  ),

  rankings: authed.guild.rankings.handler(({ input: { fields, id }, context }) =>
    context.guildLeaderboardService.getLeaderboardRankings(Guild, fields, id)
  ),
});
