/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ApiBadRequestResponse,
  ApiExcludeEndpoint,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from "@nestjs/swagger";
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
  SkyBlockIconDto,
  SkyBlockPriceDto,
  SkyBlockProfileDto,
  SkyBlockTooltipDto,
} from "#dtos";
import {
  ErrorResponse,
  GetSkyBlockBingoResponse,
  GetSkyBlockMayorResponse,
  GetSkyBlockPriceResponse,
  GetSkyBlockProfileResponse,
  GetSkyBlockProfilesResponse,
  PlayerNotFoundException,
  SkyBlockNotFoundException,
  SkyBlockUnavailableException,
} from "@statsify/api-client";
import {
  SkyBlockIconsService,
  iconCacheControl,
  packCacheControl,
} from "./skyblock-icons.service.js";
import { SkyBlockPricesService } from "./skyblock-prices.service.js";
import { SkyBlockResourcesService } from "./skyblock-resources.service.js";
import { SkyBlockService } from "./skyblock.service.js";
import { parseIconKey } from "@statsify/skyblock/icon-key";
import type { FastifyReply } from "fastify";

@Controller("/skyblock")
@ApiTags("SkyBlock")
export class SkyBlockController {
  private readonly skyblockService: SkyBlockService;
  private readonly pricesService: SkyBlockPricesService;
  private readonly resourcesService: SkyBlockResourcesService;
  private readonly iconsService: SkyBlockIconsService;

  constructor(
    skyblockService: SkyBlockService,
    pricesService: SkyBlockPricesService,
    resourcesService: SkyBlockResourcesService,
    iconsService: SkyBlockIconsService
  ) {
    this.skyblockService = skyblockService;
    this.pricesService = pricesService;
    this.resourcesService = resourcesService;
    this.iconsService = iconsService;
  }

  @ApiOperation({
    summary: "Get a Player's SkyBlock Profiles",
    description:
      "When Hypixel can't be asked, the stored copy is returned with stale set and its fetchedAt.",
  })
  @ApiOkResponse({ type: GetSkyBlockProfilesResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiNotFoundResponse({
    type: SkyBlockNotFoundException,
    description: "player or skyblock",
  })
  @ApiServiceUnavailableResponse({ type: SkyBlockUnavailableException })
  @Auth({ role: AuthRole.WORKER, weight: 2 })
  @Get("/profiles")
  async getProfiles(@Query() { player, cache }: CachedPlayerDto) {
    return {
      success: true,
      player: await this.skyblockService.getProfiles(player, cache),
    };
  }

  @ApiOperation({
    summary: "Get a SkyBlock Profile",
    description:
      "The requested sections of the player's member, computed from the stored copy of their profiles. Until the price map and items resource are built, the sections that need them are left out and listed in marketDown, and the request fails only when every one does.",
  })
  @ApiOkResponse({ type: GetSkyBlockProfileResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiNotFoundResponse({
    type: SkyBlockNotFoundException,
    description: "player, skyblock or profile",
  })
  @ApiServiceUnavailableResponse({ type: SkyBlockUnavailableException })
  @Auth({ role: AuthRole.WORKER, weight: 3 })
  @Get("/profile")
  async getProfile(@Query() { player, profile: name, sections, cache }: SkyBlockProfileDto) {
    const profile = await this.skyblockService.getProfile(player, sections, cache, name);

    return {
      success: true,
      profile,
    };
  }

  @ApiOperation({
    summary: "Get the SkyBlock Mayor",
    description: "The mayor in office and their perks, from Hypixel's election resource.",
  })
  @ApiOkResponse({ type: GetSkyBlockMayorResponse })
  @ApiServiceUnavailableResponse({
    type: SkyBlockUnavailableException,
    description: "hypixel",
  })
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

  @ApiOperation({
    summary: "Get a Player's SkyBlock Bingo",
    description:
      "This month's Bingo card with the player's points and completed goals. Each request asks Hypixel for the player's Bingo.",
  })
  @ApiOkResponse({ type: GetSkyBlockBingoResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiNotFoundResponse({ type: PlayerNotFoundException })
  @ApiServiceUnavailableResponse({ type: SkyBlockUnavailableException })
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
  @ApiExcludeEndpoint()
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
  @ApiExcludeEndpoint()
  async getTooltip(
    @Query() { rarity }: SkyBlockTooltipDto,
    @Res({ passthrough: true }) reply: FastifyReply
  ) {
    const { png, packs } = await this.iconsService.getTooltip(rarity);
    reply.header("Cache-Control", packCacheControl(packs));
    return new StreamableFile(png, { type: "image/png" });
  }

  @ApiOperation({ summary: "Get What a SkyBlock Item is Worth" })
  @ApiOkResponse({ type: GetSkyBlockPriceResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiNotFoundResponse({
    type: SkyBlockNotFoundException,
    description: "item or price",
  })
  @ApiServiceUnavailableResponse({
    type: SkyBlockUnavailableException,
    description: "market",
  })
  @Auth({ role: AuthRole.WORKER, weight: 1 })
  @Get("/price")
  async getPrice(@Query() { item }: SkyBlockPriceDto) {
    const price = await this.pricesService.getPrice(item);

    return {
      success: true,
      price,
    };
  }
}
