/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole } from "./auth.role.js";
import { AuthService } from "./auth.service.js";
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { config } from "@statsify/config";
import type { FastifyReply, FastifyRequest } from "fastify";

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly reflector: Reflector;
  private readonly authService: AuthService;

  constructor(reflector: Reflector, authService: AuthService) {
    this.reflector = reflector;
    this.authService = authService;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (await config("api.ignoreAuth", { required: false })) {
      return true;
    }

    const handler = context.getHandler();

    const weight = this.reflector.get<number | undefined>("auth-weight", handler);
    const role = this.reflector.get<AuthRole | undefined>("auth-role", handler);

    if (weight === undefined || role === undefined) return true;

    const req = context.switchToHttp().getRequest<FastifyRequest>();

    const apiKey: string | undefined =
      (req.headers["x-api-key"] as string | undefined) ??
      (req.query as Record<string, string>)["key"];

    if (!apiKey) throw new UnauthorizedException();

    const keyInfo = await this.authService.limited(apiKey, weight, role);

    context.switchToHttp().getResponse<FastifyReply>().headers({
      "x-ratelimit-used": keyInfo.used,
      "x-ratelimit-total": keyInfo.limit,
      "x-ratelimit-timeout": keyInfo.resetTime,
    });

    return keyInfo.canActivate;
  }
}
