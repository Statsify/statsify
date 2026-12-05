/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Auth } from "#auth";
import { Body, Controller, Post } from "@nestjs/common";
import { Player } from "@statsify/schemas";
import { PlayerLeaderboardDto, PlayerRankingsDto } from "#dtos";
import { PlayerLeaderboardService } from "./player-leaderboard.service.js";
import { toLeaderboardQuery } from "#leaderboards";

@Controller("/player/leaderboards")
export class PlayerLeaderboardsController {
  private readonly playerLeaderboardService: PlayerLeaderboardService;

  constructor(playerLeaderboardService: PlayerLeaderboardService) {
    this.playerLeaderboardService = playerLeaderboardService;
  }

  @Post()
  @Auth({ weight: 3 })
  getPlayerLeaderboard(@Body() { field, page, player, position }: PlayerLeaderboardDto) {
    const { input, type } = toLeaderboardQuery(player, position, page);

    return this.playerLeaderboardService.getLeaderboard(Player, field, input, type);
  }

  @Post("/rankings")
  @Auth({ weight: 5 })
  async getPlayerRankings(@Body() { fields, uuid }: PlayerRankingsDto) {
    return this.playerLeaderboardService.getLeaderboardRankings(Player, fields, uuid);
  }
}
