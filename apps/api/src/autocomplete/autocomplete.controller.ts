/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Auth, AuthRole } from "#auth";
import { AutocompleteDto, AutocompleteHistoryDto, UserIdDto } from "#dtos";
import { AutocompleteService } from "./autocomplete.service.js";
import { Body, Controller, Delete, Get, Post, Query } from "@nestjs/common";

@Controller("/autocomplete")
export class AutocompleteController {
  private readonly autocompleteService: AutocompleteService;

  constructor(autocompleteService: AutocompleteService) {
    this.autocompleteService = autocompleteService;
  }

  @Auth({ role: AuthRole.ADMIN, weight: 0 })
  @Get()
  async getNames(@Query() { type, id, query }: AutocompleteDto) {
    const names = await this.autocompleteService.suggest(type, id, query);

    return {
      success: true,
      names,
    };
  }

  @Auth({ role: AuthRole.ADMIN, weight: 0 })
  @Post("/history")
  async addHistory(@Body() { type, id, name }: AutocompleteHistoryDto) {
    await this.autocompleteService.record(type, id, name);
    return { success: true };
  }

  @Auth({ role: AuthRole.ADMIN, weight: 0 })
  @Delete("/history")
  async clearHistory(@Query() { id }: UserIdDto) {
    await this.autocompleteService.clear(id);
    return { success: true };
  }
}
