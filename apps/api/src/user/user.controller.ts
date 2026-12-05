/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Auth, AuthRole } from "#auth";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Put,
  Query,
  StreamableFile,
} from "@nestjs/common";
import { UpdateUserDto, UserDto, VerifyCodeDto } from "#dtos";
import { User } from "@statsify/schemas";
import { UserService } from "./user.service.js";

@Controller("/user")
export class UserController {
  private readonly userService: UserService;

  constructor(userService: UserService) {
    this.userService = userService;
  }

  @Get()
  @Auth({ role: AuthRole.ADMIN })
  async getUser(@Query() { tag }: UserDto) {
    const user = await this.userService.get(tag);

    return {
      success: !!user,
      user,
    };
  }

  @Patch()
  @Auth({ role: AuthRole.ADMIN })
  async updateUser(@Query() { tag }: UserDto, @Body() body: UpdateUserDto) {
    const user = await this.userService.update(tag, body as Partial<User>);

    return {
      success: !!user,
      user,
    };
  }

  @Get("/badge")
  @Auth({ role: AuthRole.ADMIN })
  async getUserBadge(@Query() { tag }: UserDto) {
    const badge = await this.userService.getBadge(tag);

    return new StreamableFile(badge, { type: "image/png" });
  }

  @Put("/badge")
  @Auth({ role: AuthRole.ADMIN })
  async setUserBadge(@Query() { tag }: UserDto, @Body() body: Buffer) {
    await this.userService.updateBadge(tag, body);
    return { success: true };
  }

  @Delete("/badge")
  @Auth({ role: AuthRole.ADMIN })
  async deleteUserBadge(@Query() { tag }: UserDto) {
    await this.userService.deleteBadge(tag);
    return { success: true };
  }

  @Put()
  @Auth({ role: AuthRole.ADMIN })
  async verifyUser(@Query() { code, uuid, id }: VerifyCodeDto) {
    let input: string;

    if (uuid) {
      input = uuid;
    } else if (code) {
      input = code;
    } else {
      throw new BadRequestException("No code or uuid provided");
    }

    const user = await this.userService.verifyUser(input, id);

    return {
      success: !!user,
      user,
    };
  }

  @Delete()
  @Auth({ role: AuthRole.ADMIN })
  async unverifyUser(@Query() { tag }: UserDto) {
    const user = await this.userService.unverifyUser(tag);

    return {
      success: !!user,
      user,
    };
  }
}
