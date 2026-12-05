/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AddKeyDto, KeyHeaderDto, KeyParamDto } from "#dtos";
import { Auth } from "./auth.decorator.js";
import { AuthRole } from "./auth.role.js";
import { AuthService } from "./auth.service.js";
import { Body, Controller, Get, Headers, Post, Query } from "@nestjs/common";

@Controller("/auth")
export class AuthController {
  private readonly authService: AuthService;

  constructor(authService: AuthService) {
    this.authService = authService;
  }

  @Post("/key")
  @Auth({ role: AuthRole.ADMIN })
  async createKey(@Body() { name }: AddKeyDto): Promise<string> {
    return this.authService.createKey({ name });
  }

  @Get("/key")
  @Auth()
  async getKey(@Query() { key }: KeyParamDto, @Headers() { "x-api-key": keyHeader }: KeyHeaderDto) {
    const keyData = await this.authService.getKey((key ?? keyHeader)!);

    return {
      success: !!keyData,
      key: keyData,
    };
  }
}
