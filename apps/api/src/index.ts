/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import mongoose from "mongoose";
import { AuthService } from "#auth";
import { CommandsService } from "#commands";
import { GuildLeaderboardService, GuildService } from "#guild";
import { HypixelService } from "#hypixel";
import { Logger } from "@statsify/logger";
import { PlayerLeaderboardService, PlayerSearchService, PlayerService } from "#player";
import { SessionService } from "#session";
import { Severity, setGlobalOptions } from "@typegoose/typegoose";
import { SkinService } from "#skin";
import {
  SkyBlockCopiesService,
  SkyBlockHeadsService,
  SkyBlockLeaderboardService,
  SkyBlockPricesService,
  SkyBlockResourcesService,
  SkyBlockSearchService,
  SkyBlockService,
} from "#skyblock";
import { UserService } from "#user";
import { config } from "@statsify/config";
import { createApp } from "./app.ts";
import { createRedisConnection } from "#redis";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";

const logger = new Logger("api");
const handleError = logger.error.bind(logger);

const sentryDsn = await config("sentry.apiDsn", { required: false });

if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    integrations: [
      new Sentry.Integrations.Http({ tracing: false, breadcrumbs: true }),
      new Sentry.Integrations.Mongo({ useMongoose: true }),
    ],
    normalizeDepth: 3,
    tracesSampleRate: await config("sentry.tracesSampleRate"),
    environment: await config("environment"),
  });
}

const mediaRoot = await config("api.mediaRoot");

await mkdir(join(mediaRoot, "badges"), { recursive: true });

// Removes the _id fields created from sub classes of documents
setGlobalOptions({
  options: { allowMixed: Severity.ALLOW },
  schemaOptions: { _id: false },
});

const { connection: mongo } = await mongoose.connect(await config("database.mongoUri"), {
  maxPoolSize: 200,
  minPoolSize: 20,
});
const redis = await createRedisConnection(await config("database.redisUrl"));

const hypixelService = new HypixelService();
const playerSearchService = new PlayerSearchService(redis);
const playerLeaderboardService = new PlayerLeaderboardService(() => playerService, redis);
const skyblockSearchService = new SkyBlockSearchService(redis);
const skyblockCopiesService = new SkyBlockCopiesService(redis);
const skyblockPricesService = new SkyBlockPricesService(
  hypixelService,
  skyblockSearchService,
  skyblockCopiesService,
  redis
);
const skyblockResourcesService = new SkyBlockResourcesService(
  hypixelService,
  skyblockCopiesService
);
const skyblockLeaderboardService = new SkyBlockLeaderboardService(() => playerService, redis);
const skyblockService = new SkyBlockService(
  () => playerService,
  hypixelService,
  skyblockPricesService,
  skyblockResourcesService,
  skyblockLeaderboardService,
  redis
);
const playerService = new PlayerService(
  hypixelService,
  playerLeaderboardService,
  playerSearchService,
  skyblockService
);
const guildLeaderboardService = new GuildLeaderboardService(redis);

const app = createApp(
  {
    authService: new AuthService(redis),
    commandsService: new CommandsService(),
    guildService: new GuildService(hypixelService, playerService, guildLeaderboardService),
    guildLeaderboardService,
    hypixelService,
    playerService,
    playerLeaderboardService,
    playerSearchService,
    sessionService: new SessionService(playerService),
    skinService: new SkinService(redis),
    skyblockService,
    skyblockHeadsService: new SkyBlockHeadsService(redis),
    skyblockLeaderboardService,
    skyblockPricesService,
    skyblockResourcesService,
    skyblockSearchService,
    userService: new UserService(),
  },
  { mongo, redis }
);

const host = "127.0.0.1";
const port = await config("api.port");

app.listen({ host, port }, () => {
  logger.log(`Listening on http://${host}:${port}`);
});

process.on("uncaughtException", handleError);
process.on("unhandledRejection", handleError);
