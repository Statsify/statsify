/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Auth } from "#auth";
import { Controller, Get, Query, StreamableFile } from "@nestjs/common";
import {
  HeadDto,
  KartRenderDto,
  PlayerDto,
  SkinRenderDto,
  SmashRenderDto,
  WarlordsRenderDto,
} from "#dtos";
import { SkinService } from "./skin.service.js";

@Controller("/skin")
export class SkinController {
  private readonly skinService: SkinService;

  constructor(skinService: SkinService) {
    this.skinService = skinService;
  }

  @Get("/head")
  @Auth()
  async getHead(@Query() { uuid, size }: HeadDto) {
    const head = await this.skinService.getHead(uuid, size);

    return new StreamableFile(head, { type: "image/png" });
  }

  @Get()
  @Auth()
  async getRender(@Query() { uuid, ...options }: SkinRenderDto) {
    const render = await this.skinService.getRender(uuid, false, options);
    return new StreamableFile(render, { type: "image/png" });
  }

  @Get("/extruded")
  @Auth()
  async getExtrudedRender(@Query() { uuid, ...options }: SkinRenderDto) {
    const render = await this.skinService.getRender(uuid, true, options);
    return new StreamableFile(render, { type: "image/png" });
  }

  @Get("/kart")
  @Auth()
  async getKartRender(@Query() options: KartRenderDto) {
    const render = await this.skinService.getKartRender(options);
    return new StreamableFile(render, { type: "image/png" });
  }

  @Get("/warlords")
  @Auth()
  async getWarlordsRender(@Query() options: WarlordsRenderDto) {
    const render = await this.skinService.getWarlordsRender(options);
    return new StreamableFile(render, { type: "image/png" });
  }

  @Get("/smash")
  @Auth()
  async getSmashRender(@Query() options: SmashRenderDto) {
    const render = await this.skinService.getSmashRender(options);
    return new StreamableFile(render, { type: "image/png" });
  }

  @Get("/textures")
  @Auth()
  async getTextures(@Query() { player }: PlayerDto) {
    const skin = await this.skinService.getSkin(player);
    return { success: !!skin, skin };
  }
}
