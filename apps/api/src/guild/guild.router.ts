/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Guild } from "@statsify/schemas";
import { authed } from "../orpc.ts";
import { getGuild } from "./guild.service.ts";
import { getGuildLeaderboard } from "./leaderboards/guild-leaderboard.service.ts";
import { getLeaderboardRankings } from "#leaderboards";

export const guildRouter = authed.guild.router({
  get: authed.guild.get.handler(async ({ input: { guild: tag, type, cache } }) => {
    const guild = await getGuild(tag, type, cache);

    return {
      success: !!guild,
      guild,
    };
  }),

  leaderboard: authed.guild.leaderboard.handler(({ input }) => getGuildLeaderboard(input)),

  rankings: authed.guild.rankings.handler(({ input: { fields, id } }) =>
    getLeaderboardRankings(Guild, fields, id)
  ),
});
