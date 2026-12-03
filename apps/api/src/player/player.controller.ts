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
import { Auth, AuthRole } from "#auth";
import { Body, Controller, Delete, Get, Post, Query } from "@nestjs/common";
import {
  CachedPlayerDto,
  PlayerDto,
  PlayerGroupDto,
  UpdatePlayerDto,
} from "#dtos";
import {
  DeletePlayerResponse,
  ErrorResponse,
  GetPlayerResponse,
  GetStatusResponse,
  HypixelUnavailableException,
  PlayerNotFoundException,
  StatusNotFoundException,
} from "@statsify/api-client";

import { PlayerService } from "./player.service.js";

@Controller("/player")
@ApiTags("Player")
export class PlayerController {
  readonly #playerService: PlayerService;

  constructor(playerService: PlayerService) {
    this.#playerService = playerService;
  }

  @ApiOperation({ summary: "Get a Player" })
  @ApiOkResponse({ type: GetPlayerResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiNotFoundResponse({ type: PlayerNotFoundException })
  @ApiServiceUnavailableResponse({ type: HypixelUnavailableException })
  @Auth()
  @Get()
  async getPlayer(@Query() { player: tag, cache }: CachedPlayerDto) {
    const { player, hypixelError } = await this.#playerService.getWithFallback(tag, cache);

    if (!player) throw new PlayerNotFoundException();

    return {
      success: !!player,
      player,
      hypixelUnavailable: Boolean(hypixelError),
    };
  }

  @ApiOperation({ summary: "Update a Player" })
  @Auth({ role: AuthRole.WORKER, weight: 0 })
  @Post()
  updatePlayer(@Body() player: UpdatePlayerDto) {
    return this.#playerService.update(player);
  }

  @ApiOperation({ summary: "Get a Group of Players" })
  @Auth({ role: AuthRole.WORKER, weight: 10 })
  @Get("/group")
  getPlayerGroup(@Query() { start, end }: PlayerGroupDto) {
    return this.#playerService.getPlayers(start, end);
  }

  @ApiOperation({ summary: "Deletes a Player" })
  @ApiOkResponse({ type: DeletePlayerResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @Auth({ role: AuthRole.ADMIN })
  @Delete()
  async deletePlayer(@Query() { player }: PlayerDto) {
    const deleted = await this.#playerService.delete(player);

    return {
      success: deleted,
    };
  }

  @ApiOperation({ summary: "Get the Status of a Player" })
  @ApiOkResponse({ type: GetStatusResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiNotFoundResponse({ type: StatusNotFoundException })
  @ApiNotFoundResponse({ type: PlayerNotFoundException })
  @ApiServiceUnavailableResponse({ type: HypixelUnavailableException })
  @Auth({ weight: 2 })
  @Get("/status")
  async getStatus(@Query() { player: tag }: PlayerDto) {
    const status = await this.#playerService.getStatus(tag);

    return {
      success: !!status,
      status,
    };
  }
}
