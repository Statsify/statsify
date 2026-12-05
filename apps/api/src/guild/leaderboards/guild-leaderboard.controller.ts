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
import { Guild } from "@statsify/schemas";
import { GuildLeaderboardDto, GuildRankingDto } from "#dtos";
import { GuildLeaderboardService } from "./guild-leaderboard.service.js";

@Controller("/guild/leaderboards")
export class GuildLeaderboardController {
  private readonly guildLeaderboardService: GuildLeaderboardService;

  constructor(guildLeaderboardService: GuildLeaderboardService) {
    this.guildLeaderboardService = guildLeaderboardService;
  }

  @Post()
  @Auth({ weight: 10 })
  async getGuildLeaderboard(@Body() { field, page, guild, position, value }: GuildLeaderboardDto) {
    let input: number | string;
    let type: LeaderboardQuery;

    if (guild) {
      input = guild;
      type = LeaderboardQuery.INPUT;
    } else if (position) {
      input = position;
      type = LeaderboardQuery.POSITION;
    } else if (value !== undefined) {
      input = value;
      type = LeaderboardQuery.VALUE;
    } else {
      input = page;
      type = LeaderboardQuery.PAGE;
    }

    const leaderboard = await this.guildLeaderboardService.getLeaderboard(
      Guild,
      field,
      input,
      type
    );

    return leaderboard;
  }

  @Post("/rankings")
  @Auth({ weight: 3 })
  async getGuildRanking(@Body() { fields, id }: GuildRankingDto) {
    return this.guildLeaderboardService.getLeaderboardRankings(Guild, fields, id);
  }
}
