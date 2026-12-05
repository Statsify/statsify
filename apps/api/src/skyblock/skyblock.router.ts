/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  LeaderboardQuery,
  SkyBlockNotFoundException,
  SkyBlockUnavailableException,
} from "@statsify/api-client";
import { SkyBlockStats } from "@statsify/schemas";
import { authed, png } from "../orpc.ts";

export const skyblockRouter = authed.skyblock.router({
  profiles: authed.skyblock.profiles.handler(async ({ input: { player, cache }, context }) => ({
    success: true,
    player: await context.skyblockService.getProfiles(player, cache),
  })),

  profile: authed.skyblock.profile.handler(
    async ({ input: { player, profile, sections, cache }, context }) => ({
      success: true,
      profile: await context.skyblockService.getProfile(player, sections, cache, profile),
    })
  ),

  price: authed.skyblock.price.handler(async ({ input: { item }, context }) => ({
    success: true,
    price: await context.skyblockPricesService.getPrice(item),
  })),

  mayor: authed.skyblock.mayor.handler(async ({ context }) => {
    const mayor = await context.skyblockResourcesService.getMayor();
    if (!mayor) throw new SkyBlockUnavailableException("hypixel");

    return {
      success: true,
      mayor,
    };
  }),

  bingo: authed.skyblock.bingo.handler(async ({ input: { player }, context }) => ({
    success: true,
    bingo: await context.skyblockService.getBingo(player),
  })),

  head: authed.skyblock.head.handler(async ({ input: { hash }, context }) => {
    const head = await context.skyblockHeadsService.getHead(hash);
    if (!head) throw new SkyBlockNotFoundException("head");
    return png(head);
  }),

  items: authed.skyblock.items.handler(async ({ input: { query }, context }) => ({
    success: true,
    items: await context.skyblockSearchService.get(query),
  })),

  leaderboard: authed.skyblock.leaderboard.handler(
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

      return context.skyblockLeaderboardService.getLeaderboard(SkyBlockStats, field, input, type);
    }
  ),

  rankings: authed.skyblock.rankings.handler(({ input: { player }, context }) =>
    context.skyblockLeaderboardService.getPlayerRankings(player)
  ),
});
