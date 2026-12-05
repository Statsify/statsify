/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Auth } from "#auth";
import { Controller, Get, Query } from "@nestjs/common";
import { GuildDto } from "#dtos";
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
}
