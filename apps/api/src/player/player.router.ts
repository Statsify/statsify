/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { LeaderboardQuery, PlayerNotFoundException } from "@statsify/api-client";
import { PLAYER_CACHE_DURATION } from "./player.service.ts";
import { Player } from "@statsify/schemas";
import { authed } from "../orpc.ts";

export const playerRouter = authed.player.router({
  get: authed.player.get.handler(async ({ input: { player: tag, cache }, context }) => {
    const { player, hypixelError } = await context.playerService.getWithFallback(tag, cache);

    if (!player) throw new PlayerNotFoundException();

    return {
      success: !!player,
      player,
      hypixelUnavailable: Boolean(hypixelError),
      cachedAt: player.expiresAt - PLAYER_CACHE_DURATION,
    };
  }),

  update: authed.player.update.handler(({ input, context }) => context.playerService.update(input)),

  group: authed.player.group.handler(({ input: { start, end }, context }) =>
    context.playerService.getPlayers(start, end)
  ),

  delete: authed.player.delete.handler(async ({ input: { query }, context }) => {
    const deleted = await context.playerService.delete(query.player);

    return {
      success: deleted,
    };
  }),

  status: authed.player.status.handler(async ({ input: { player: tag }, context }) => {
    const status = await context.playerService.getStatus(tag);

    return {
      success: !!status,
      status,
    };
  }),

  search: authed.player.search.handler(async ({ input: { query }, context }) => {
    const players = await context.playerSearchService.get(query);

    return {
      success: true,
      players,
    };
  }),

  leaderboard: authed.player.leaderboard.handler(
    ({ input: { field, page, player, position }, context }) => {
      let input: number | string;
      let type: LeaderboardQuery;

      if (player) {
        input = player;
        type = LeaderboardQuery.INPUT;
      } else if (position) {
        input = position;
        type = LeaderboardQuery.POSITION;
      } else {
        input = page;
        type = LeaderboardQuery.PAGE;
      }

      return context.playerLeaderboardService.getLeaderboard(Player, field, input, type);
    }
  ),

  rankings: authed.player.rankings.handler(({ input: { fields, uuid }, context }) =>
    context.playerLeaderboardService.getLeaderboardRankings(Player, fields, uuid)
  ),
});
