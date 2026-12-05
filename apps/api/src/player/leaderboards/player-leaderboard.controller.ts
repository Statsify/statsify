/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Auth } from "#auth";
import { Body, Controller, Post } from "@nestjs/common";
import { LeaderboardQuery } from "@statsify/api-client";
import { Player } from "@statsify/schemas";
import { PlayerLeaderboardDto, PlayerRankingsDto } from "#dtos";
import { PlayerLeaderboardService } from "./player-leaderboard.service.js";
import { countLeaderboardDemand } from "#leaderboards";

@Controller("/player/leaderboards")
export class PlayerLeaderboardsController {
  private readonly playerLeaderboardService: PlayerLeaderboardService;

  constructor(playerLeaderboardService: PlayerLeaderboardService) {
    this.playerLeaderboardService = playerLeaderboardService;
  }

  @Post()
  @Auth({ weight: 3 })
  getPlayerLeaderboard(@Body() { field, page, player, position }: PlayerLeaderboardDto) {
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

    return this.playerLeaderboardService.getLeaderboard(Player, field, input, type);
  }

  @Post("/rankings")
  @Auth({ weight: 5 })
  async getPlayerRankings(@Body() { fields, uuid }: PlayerRankingsDto) {
    const rankings = await this.playerLeaderboardService.getLeaderboardRankings(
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
  }
}
