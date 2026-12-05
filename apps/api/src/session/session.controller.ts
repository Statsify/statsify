/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Auth, AuthRole } from "#auth";
import { Controller, Delete, Get, Patch, Query } from "@nestjs/common";
import { PlayerDto, SessionDto, UserIdDto } from "#dtos";
import { SessionService } from "./session.service.js";

@Controller("/session")
export class SessionController {
  private readonly sessionService: SessionService;

  constructor(sessionService: SessionService) {
    this.sessionService = sessionService;
  }

  @Get()
  @Auth({ weight: 2 })
  async getSession(@Query() { player: tag, userUuid }: SessionDto) {
    const player = await this.sessionService.get(tag, userUuid);

    return {
      success: !!player,
      player,
    };
  }

  @Patch()
  @Auth({ role: AuthRole.MEMBER })
  async resetSession(@Query() { player: tag }: PlayerDto) {
    const player = await this.sessionService.getAndReset(tag);
    return { success: !!player, player };
  }

  @Delete()
  @Auth({ role: AuthRole.MEMBER })
  async deleteSession(@Query() { id }: UserIdDto) {
    await this.sessionService.delete(id);
    return { success: true };
  }
}
