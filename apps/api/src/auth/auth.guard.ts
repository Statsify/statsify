/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole } from "./auth.role.js";
import { AuthService } from "./auth.service.js";
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { config } from "@statsify/util";
import type { FastifyReply, FastifyRequest } from "fastify";

@Injectable()
export class AuthGuard implements CanActivate {
  readonly #reflector: Reflector;
  readonly #authService: AuthService;

  constructor(
    reflector: Reflector,
    authService: AuthService
  ) {
    this.#reflector = reflector;
    this.#authService = authService;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (await config("api.ignoreAuth", { required: false })) {
      return true;
    }

    const handler = context.getHandler();

    const weight = this.#reflector.get<number>("auth-weight", handler);
    const role = this.#reflector.get<AuthRole>("auth-role", handler);
    const siteUnlimited = this.#reflector.get<boolean>("auth-site-unlimited", handler);

    if (weight === undefined || role === undefined) return true;

    const req = context.switchToHttp().getRequest<FastifyRequest>();

    const apiKey: string =
      (req.headers["x-api-key"] as string) ??
      (req.query as Record<string, string>)["key"];

    if (!apiKey) throw new UnauthorizedException();

    const keyInfo = await this.#authService.limited(apiKey, weight, role, siteUnlimited);

    context.switchToHttp().getResponse<FastifyReply>().headers({
      "x-ratelimit-used": keyInfo.used,
      "x-ratelimit-total": keyInfo.limit,
      "x-ratelimit-timeout": keyInfo.resetTime,
    });

    return keyInfo.canActivate;
  }
}
