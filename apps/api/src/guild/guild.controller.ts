/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Auth } from "#auth";
import { Controller, Get, Query } from "@nestjs/common";
import { GuildDto, GuildSearchDto } from "#dtos";
import { GuildService } from "./guild.service.js";

@Controller("/guild")
export class GuildController {
  private readonly guildService: GuildService;

  constructor(guildService: GuildService) {
    this.guildService = guildService;
  }

  @Get()
  @Auth({ weight: 120 })
  async getGuild(@Query() { guild: tag, type, cache }: GuildDto) {
    const guild = await this.guildService.get(tag, type, cache);

    return {
      success: !!guild,
      guild,
    };
  }

  @ApiOperation({ summary: "Get Stored Guild Names Starting With a Query" })
  @ApiOkResponse({ type: GetGuildSearchResponse })
  @Auth({ weight: 0 })
  @Get("/search")
  async searchGuilds(@Query() { query }: GuildSearchDto) {
    const guilds = await this.guildService.search(query);

    return {
      success: true,
      guilds: guilds.map((guild) => guild.name),
    };
  }
}
