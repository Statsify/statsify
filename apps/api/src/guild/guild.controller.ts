/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from "@nestjs/swagger";
import { Auth } from "#auth";
import { Controller, Get, Query } from "@nestjs/common";
import {
  ErrorResponse,
  GetGuildResponse,
  GuildNotFoundException,
  HypixelUnavailableException,
  PlayerNotFoundException,
} from "@statsify/api-client";
import { GuildDto } from "#dtos";
import { GuildService } from "./guild.service.js";

@Controller("/guild")
@ApiTags("Guild")
export class GuildController {
  private readonly guildService: GuildService;

  constructor(guildService: GuildService) {
    this.guildService = guildService;
  }

  @ApiOperation({ summary: "Get a Guild" })
  @ApiOkResponse({ type: GetGuildResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiNotFoundResponse({ type: PlayerNotFoundException })
  @ApiNotFoundResponse({ type: GuildNotFoundException })
  @ApiServiceUnavailableResponse({ type: HypixelUnavailableException })
  @Get()
  @Auth({ weight: 120 })
  async getGuild(@Query() { guild: tag, type, cache }: GuildDto) {
    const { guild, hypixelUnavailable } = await this.guildService.get(tag, type, cache);

    return {
      success: !!guild,
      guild,
      hypixelUnavailable,
    };
  }
}
