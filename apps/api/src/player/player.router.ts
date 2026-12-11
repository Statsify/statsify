/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  deletePlayer,
  getPlayer,
  getPlayerStatus,
  getPlayers,
  updatePlayer,
} from "./player.service.ts";
import { Player } from "@statsify/schemas";
import { PlayerNotFoundException } from "@statsify/api-client";
import { authed } from "../orpc.ts";
import { getLeaderboardRankings } from "#leaderboards";
import { getPlayerLeaderboard } from "./leaderboards/player-leaderboard.service.ts";
import { searchPlayers } from "./search/player-search.service.ts";

export const playerRouter = authed.player.router({
  get: authed.player.get.handler(async ({ input: { player: tag, cache } }) => {
    const player = await getPlayer(tag, cache);

    if (!player) throw new PlayerNotFoundException();

    return {
      success: !!player,
      player,
    };
  }),

  update: authed.player.update.handler(({ input }) => updatePlayer(input)),

  group: authed.player.group.handler(({ input: { start, end } }) => getPlayers(start, end)),

  delete: authed.player.delete.handler(async ({ input: { query } }) => {
    const deleted = await deletePlayer(query.player);

    return {
      success: deleted,
    };
  }),

  status: authed.player.status.handler(async ({ input: { player: tag } }) => {
    const status = await getPlayerStatus(tag);

    return {
      success: !!status,
      status,
    };
  }),

  search: authed.player.search.handler(async ({ input: { query } }) => {
    const players = await searchPlayers(query);

    return {
      success: true,
      players,
    };
  }),

  leaderboard: authed.player.leaderboard.handler(({ input }) => getPlayerLeaderboard(input)),

  rankings: authed.player.rankings.handler(({ input: { fields, uuid } }) =>
    getLeaderboardRankings(Player, fields, uuid)
  ),
});
