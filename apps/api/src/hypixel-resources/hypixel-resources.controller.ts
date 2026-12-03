/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { Auth } from "#auth";
import { Controller, Get } from "@nestjs/common";
import {
  ErrorResponse,
  GetGamecountsResponse,
  GetWatchdogResponse,
} from "@statsify/api-client";
import { HypixelService } from "#hypixel";

@Controller("/hypixelresources")
@ApiTags("Hypixel Resources")
export class HypixelResourcesController {
  readonly #hypixelService: HypixelService;

  constructor(hypixelService: HypixelService) {
    this.#hypixelService = hypixelService;
  }

  @Get("/watchdog")
  @ApiOperation({ summary: "Get Watchdog Stats" })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiOkResponse({ type: GetWatchdogResponse })
  @Auth()
  async getWatchdog() {
    const watchdog = await this.#hypixelService.getWatchdog();

    return {
      success: !!watchdog,
      watchdog,
    };
  }

  @Get("/gamecounts")
  @ApiOperation({ summary: "Get Hypixel Game Counts" })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiOkResponse({ type: GetGamecountsResponse })
  @Auth()
  async getGameCounts() {
    const gamecounts = await this.#hypixelService.getGameCounts();

    return {
      success: !!gamecounts,
      gamecounts,
    };
  }
}
