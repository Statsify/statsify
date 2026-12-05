/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Auth, AuthRole } from "#auth";
import { CachedPlayerDto, SkyBlockHeadDto, SkyBlockPriceDto, SkyBlockProfileDto } from "#dtos";
import { Controller, Get, Query, StreamableFile } from "@nestjs/common";
import { SkyBlockHeadsService } from "./skyblock-heads.service.js";
import { SkyBlockNotFoundException } from "@statsify/api-client";
import { SkyBlockPricesService } from "./skyblock-prices.service.js";
import { SkyBlockService } from "./skyblock.service.js";

@Controller("/skyblock")
export class SkyBlockController {
  private readonly skyblockService: SkyBlockService;
  private readonly pricesService: SkyBlockPricesService;
  private readonly headsService: SkyBlockHeadsService;

  constructor(
    skyblockService: SkyBlockService,
    pricesService: SkyBlockPricesService,
    headsService: SkyBlockHeadsService
  ) {
    this.skyblockService = skyblockService;
    this.pricesService = pricesService;
    this.headsService = headsService;
  }

  @Auth({ role: AuthRole.WORKER, weight: 2 })
  @Get("/profiles")
  async getProfiles(@Query() { player, cache }: CachedPlayerDto) {
    return {
      success: true,
      player: await this.skyblockService.getProfiles(player, cache),
    };
  }

  @Auth({ role: AuthRole.WORKER, weight: 3 })
  @Get("/profile")
  async getProfile(@Query() { player, profile: name, sections, cache }: SkyBlockProfileDto) {
    const profile = await this.skyblockService.getProfile(player, sections, cache, name);

    return {
      success: true,
      profile,
    };
  }

  @Auth({ role: AuthRole.WORKER, weight: 1 })
  @Get("/price")
  async getPrice(@Query() { item }: SkyBlockPriceDto) {
    const price = await this.pricesService.getPrice(item);

    return {
      success: true,
      price,
    };
  }

  @Auth({ role: AuthRole.WORKER, weight: 0 })
  @Get("/head")
  async getHead(@Query() { hash }: SkyBlockHeadDto) {
    const head = await this.headsService.getHead(hash);
    if (!head) throw new SkyBlockNotFoundException("head");
    return new StreamableFile(head, { type: "image/png" });
  }
}
