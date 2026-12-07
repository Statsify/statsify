/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { LeaderboardQuery, PlayerNotFoundException } from "@statsify/api-client";
import { Player } from "@statsify/schemas";
import { authed } from "../orpc.ts";
import { countLeaderboardDemand } from "#leaderboards";
import { setRequestAttributes } from "@statsify/logger";

export const playerRouter = authed.player.router({
  get: authed.player.get.handler(async ({ input: { player: tag, cache }, context }) => {
    setRequestAttributes({ "statsify.player.tag": tag, "statsify.cache.level": cache });

    const player = await context.playerService.get(tag, cache);

    if (player?.cached) setRequestAttributes({ "statsify.cache.hit": true });

    if (!player) throw new PlayerNotFoundException();

    return {
      success: !!player,
      player,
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

  rankings: authed.player.rankings.handler(async ({ input: { fields, uuid }, context }) => {
    const rankings = await context.playerLeaderboardService.getLeaderboardRankings(
      Player,
      fields,
      uuid
    );

    countLeaderboardDemand(
      Player,
      "rankings",
      rankings.map(({ field, rank }) => [field, rank])
    );

    return rankings;
  }),
});
