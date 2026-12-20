/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Guild } from "@statsify/schemas";
import { authed } from "../orpc.ts";
import { getGuild, getGuildWithMaster, getGuildWithMembers } from "./service.ts";

export const guildsRouter = authed.guilds.router({
  get: authed.guilds.get.handler(async ({ input: { params, query }, context }) => {
    const guild = await getGuild(context, params, query.cache);
    return guild;
  }),

  getWithMaster: authed.guilds.getWithMaster.handler(
    async ({ input: { params, query }, context }) => {
      const guild = await getGuildWithMaster(context, params, query.cache);
      return guild;
    }
  ),

  getWithMembers: authed.guilds.getWithMembers.handler(
    async ({ input: { params, query }, context }) => {
      const guild = await getGuildWithMembers(context, params, query.cache);
      return guild;
    }
  ),

  rankings: authed.guilds.rankings.handler(({ input: { fields, id }, context }) =>
    context.guildLeaderboardService.getLeaderboardRankings(Guild, fields, id)
  ),
});
