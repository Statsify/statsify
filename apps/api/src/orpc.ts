/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole, contract, getAuthMeta } from "@statsify/contract";
import { implement, ORPCError } from "@orpc/server";
import type { AuthService } from "./auth/auth.service.ts";
import type { CommandsService } from "#commands";
import type { GuildLeaderboardService, GuildService } from "#guild";
import type { HypixelService } from "#hypixel";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { PlayerLeaderboardService, PlayerSearchService, PlayerService } from "#player";
import type { SessionService } from "#session";
import type { SkinService } from "#skin";
import type {
  SkyBlockHeadsService,
  SkyBlockLeaderboardService,
  SkyBlockPricesService,
  SkyBlockResourcesService,
  SkyBlockSearchService,
  SkyBlockService,
} from "#skyblock";
import type { UserService } from "#user";
import type { RedisClient } from "#redis";
import type { Connection as MongoConnection } from "mongoose";
import { config } from "@statsify/config";

export interface Services {
  authService: AuthService;
  commandsService: CommandsService;
  guildService: GuildService;
  guildLeaderboardService: GuildLeaderboardService;
  hypixelService: HypixelService;
  playerService: PlayerService;
  playerLeaderboardService: PlayerLeaderboardService;
  playerSearchService: PlayerSearchService;
  sessionService: SessionService;
  skinService: SkinService;
  skyblockService: SkyBlockService;
  skyblockHeadsService: SkyBlockHeadsService;
  skyblockLeaderboardService: SkyBlockLeaderboardService;
  skyblockPricesService: SkyBlockPricesService;
  skyblockResourcesService: SkyBlockResourcesService;
  skyblockSearchService: SkyBlockSearchService;
  userService: UserService;
}

export interface Connections {
  redis: RedisClient;
  mongo: MongoConnection;
}

export interface Context extends Services, Connections {
  request: IncomingMessage;
  response: ServerResponse;
}

export const os = implement(contract).$context<Context>();

export const authMiddleware = os.middleware(async ({ context, procedure, next }) => {
  if (await config("api.ignoreAuth", { required: false })) {
    return next();
  }

  const { weight = 1, role = AuthRole.MEMBER } = getAuthMeta(procedure) ?? {};
  const { request, response, authService } = context;

  const apiKey =
    (request.headers["x-api-key"] as string | undefined) ??
    new URL(request.url!, "http://localhost").searchParams.get("key");

  if (!apiKey) throw new ORPCError("UNAUTHORIZED");

  const keyInfo = await authService.limited(apiKey, weight, role);

  response.setHeader("x-ratelimit-used", keyInfo.used);
  response.setHeader("x-ratelimit-total", keyInfo.limit);
  response.setHeader("x-ratelimit-timeout", keyInfo.resetTime);

  return next();
});

export const authed = os.use(authMiddleware);

export const png = (image: Buffer) => new Blob([new Uint8Array(image)], { type: "image/png" });
