/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Auth, AuthRole } from "#auth";
import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Query,
  Res,
  StreamableFile,
} from "@nestjs/common";
import {
  CachedPlayerDto,
  PlayerDto,
  SkyBlockHeadDto,
  SkyBlockIconDto,
  SkyBlockPriceDto,
  SkyBlockProfileDto,
  SkyBlockTooltipDto,
} from "#dtos";
import {
  SkyBlockIconsService,
  iconCacheControl,
  packCacheControl,
} from "./skyblock-icons.service.js";
import { SkyBlockNotFoundException, SkyBlockUnavailableException } from "@statsify/api-client";
import { SkyBlockHeadsService } from "./skyblock-heads.service.js";
import { SkyBlockPricesService } from "./skyblock-prices.service.js";
import { SkyBlockResourcesService } from "./skyblock-resources.service.js";
import { SkyBlockService } from "./skyblock.service.js";
import { parseIconKey } from "@statsify/skyblock/icon-key";
import type { FastifyReply } from "fastify";

@Controller("/skyblock")
export class SkyBlockController {
  private readonly skyblockService: SkyBlockService;
  private readonly pricesService: SkyBlockPricesService;
  private readonly resourcesService: SkyBlockResourcesService;
  private readonly headsService: SkyBlockHeadsService;
  private readonly iconsService: SkyBlockIconsService;

  constructor(
    skyblockService: SkyBlockService,
    pricesService: SkyBlockPricesService,
    resourcesService: SkyBlockResourcesService,
    headsService: SkyBlockHeadsService,
    iconsService: SkyBlockIconsService
  ) {
    this.skyblockService = skyblockService;
    this.pricesService = pricesService;
    this.resourcesService = resourcesService;
    this.headsService = headsService;
    this.iconsService = iconsService;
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
  @Get("/mayor")
  async getMayor() {
    const mayor = await this.resourcesService.getMayor();
    if (!mayor) throw new SkyBlockUnavailableException("hypixel");

    return {
      success: true,
      mayor,
    };
  }

  @Auth({ role: AuthRole.WORKER, weight: 2 })
  @Get("/bingo")
  async getBingo(@Query() { player }: PlayerDto) {
    return {
      success: true,
      bingo: await this.skyblockService.getBingo(player),
    };
  }

  @Get("/icons")
  @Auth({ role: AuthRole.WORKER, weight: 0 })
  async getIcon(
    @Query() { texture: key, size, glint }: SkyBlockIconDto,
    @Res({ passthrough: true }) reply: FastifyReply
  ) {
    const parsed = parseIconKey(key);
    if (!parsed) throw new BadRequestException("texture must be an icon key");

    const { texture, legacy } = parsed;
    const icon = await this.iconsService.getIcon(texture, size, glint === 1, legacy);
    if (!icon) throw new NotFoundException("no texture");

    reply.header("Cache-Control", iconCacheControl(icon, legacy));
    return new StreamableFile(icon.png, { type: "image/png" });
  }

  @Get("/tooltip")
  @Auth({ role: AuthRole.WORKER, weight: 0 })
  async getTooltip(
    @Query() { rarity }: SkyBlockTooltipDto,
    @Res({ passthrough: true }) reply: FastifyReply
  ) {
    const { png, packs } = await this.iconsService.getTooltip(rarity);
    reply.header("Cache-Control", packCacheControl(packs));
    return new StreamableFile(png, { type: "image/png" });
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
