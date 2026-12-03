/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from "@nestjs/swagger";
import { Auth, AuthRole } from "#auth";
import { Controller, Delete, Get, Patch, Query } from "@nestjs/common";
import {
  ErrorResponse,
  GetPlayerResponse,
  GetSessionResponse,
  HypixelUnavailableException,
  SuccessResponse,
} from "@statsify/api-client";
import { PlayerDto, SessionDto, UserIdDto } from "#dtos";
import { SessionService } from "./session.service.js";

@Controller("/session")
@ApiTags("session")
export class SessionController {
  readonly #sessionService: SessionService;

  constructor(sessionService: SessionService) {
    this.#sessionService = sessionService;
  }

  @ApiOperation({ summary: "Get the Session stats of a Player" })
  @ApiOkResponse({ type: GetSessionResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiServiceUnavailableResponse({ type: HypixelUnavailableException })
  @Get()
  @Auth({ weight: 2 })
  async getSession(@Query() { player: tag, userUuid }: SessionDto) {
    const { player, hypixelUnavailable } = await this.#sessionService.get(tag, userUuid);

    return {
      success: !!player,
      player,
      hypixelUnavailable,
    };
  }

  @ApiOperation({ summary: "Reset the Session stats of a Player" })
  @ApiOkResponse({ type: GetPlayerResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiServiceUnavailableResponse({ type: HypixelUnavailableException })
  @Patch()
  @Auth({ role: AuthRole.MEMBER })
  async resetSession(
    @Query() { player: tag }: PlayerDto
  ) {
    const player = await this.#sessionService.getAndReset(tag);
    return { success: !!player, player };
  }

  @ApiOperation({ summary: "Delete the Session stats of a Player" })
  @ApiOkResponse({ type: SuccessResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @Delete()
  @Auth({ role: AuthRole.MEMBER })
  async deleteSession(
    @Query() { id }: UserIdDto
  ) {
    await this.#sessionService.delete(id);
    return { success: true };
  }
}
