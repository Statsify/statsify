/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Player } from "@statsify/schemas";
import { authed } from "../orpc.ts";
import { getPlayer } from "./service.ts";

export const playersRouter = authed.players.router({
  get: authed.players.get.handler(async ({ input: { params, query }, context }) => {
    const player = await getPlayer(context, params.slug, query.cache);
    return player;
  }),

  update: authed.players.update.handler(({ input, context }) =>
    context.playerService.update(input)
  ),

  group: authed.players.group.handler(({ input: { start, end }, context }) =>
    context.playerService.getPlayers(start, end)
  ),

  delete: authed.players.delete.handler(async ({ input: { query }, context }) => {
    const deleted = await context.playerService.delete(query.player);

    return {
      success: deleted,
    };
  }),

  status: authed.players.status.handler(async ({ input: { player: tag }, context }) => {
    const status = await context.playerService.getStatus(tag);

    return {
      success: !!status,
      status,
    };
  }),

  rankings: authed.players.rankings.handler(({ input: { fields, uuid }, context }) =>
    context.playerLeaderboardService.getLeaderboardRankings(Player, fields, uuid)
  ),
});
