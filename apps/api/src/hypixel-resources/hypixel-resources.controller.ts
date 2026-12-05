/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Auth } from "#auth";
import { Controller, Get } from "@nestjs/common";
import { HypixelService } from "#hypixel";

@Controller("/hypixelresources")
export class HypixelResourcesController {
  private readonly hypixelService: HypixelService;

  constructor(hypixelService: HypixelService) {
    this.hypixelService = hypixelService;
  }

  @Get("/watchdog")
  @Auth()
  async getWatchdog() {
    const watchdog = await this.hypixelService.getWatchdog();

    return {
      success: !!watchdog,
      watchdog,
    };
  }

  @Get("/gamecounts")
  @Auth()
  async getGameCounts() {
    const gamecounts = await this.hypixelService.getGameCounts();

    return {
      success: !!gamecounts,
      gamecounts,
    };
  }
}
