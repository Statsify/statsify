/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { contract } from "@statsify/contract";
import { implement } from "@orpc/server";
import type { AuthService } from "#auth";
import type { CommandsService } from "#commands";
import type { GuildLeaderboardService, GuildService } from "#guild";
import type { HypixelService } from "#hypixel";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { PlayerLeaderboardService, PlayerSearchService, PlayerService } from "#player";
import type { SessionService } from "#session";
import type { SkinService } from "#skin";
import type { UserService } from "#user";
import type { RedisClient } from "#redis";
import type { Connection as MongoConnection } from "mongoose";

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

export const png = (image: Buffer) => new Blob([new Uint8Array(image)], { type: "image/png" });
