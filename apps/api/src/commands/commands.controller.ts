/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Auth, AuthRole } from "#auth";
import { CommandDto } from "#dtos";
import { CommandsService } from "./commands.service.js";
import { Controller, Get, Patch, Query } from "@nestjs/common";

@Controller("/commands")
export class CommandsController {
  private readonly commandService: CommandsService;

  constructor(commandService: CommandsService) {
    this.commandService = commandService;
  }

  @Get()
  @Auth({ role: AuthRole.ADMIN })
  async getCommandUsage() {
    const usage = await this.commandService.getCommandUsage();

    return {
      success: true,
      usage,
    };
  }

  @Patch()
  @Auth({ role: AuthRole.ADMIN })
  async patchCommandRun(@Query() { command }: CommandDto) {
    await this.commandService.incrementCommandRun(command);

    return { success: true };
  }
}
