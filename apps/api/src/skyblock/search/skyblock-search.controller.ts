/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Auth, AuthRole } from "#auth";
import { Controller, Get, Query } from "@nestjs/common";
import { SkyBlockItemsDto } from "#dtos";
import { SkyBlockSearchService } from "./skyblock-search.service.js";

@Controller("/skyblock/items")
export class SkyBlockSearchController {
  private readonly searchService: SkyBlockSearchService;

  constructor(searchService: SkyBlockSearchService) {
    this.searchService = searchService;
  }

  @Auth({ role: AuthRole.WORKER, weight: 0 })
  @Get()
  async getItems(@Query() { query }: SkyBlockItemsDto) {
    const items = await this.searchService.get(query);

    return {
      success: true,
      items,
    };
  }
}
