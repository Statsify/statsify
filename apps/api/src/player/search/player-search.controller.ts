/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Auth } from "#auth";
import { Controller, Get, Query } from "@nestjs/common";
import { PlayerSearchDto } from "#dtos";
import { PlayerSearchService } from "./player-search.service.js";

@Controller("/player/search")
export class PlayerSearchController {
  private readonly playerSearchService: PlayerSearchService;

  constructor(playerSearchService: PlayerSearchService) {
    this.playerSearchService = playerSearchService;
  }

  @Auth({ weight: 0 })
  @Get()
  async getPlayers(@Query() { query }: PlayerSearchDto) {
    const players = await this.playerSearchService.get(query);

    return {
      success: true,
      players,
    };
  }
}
