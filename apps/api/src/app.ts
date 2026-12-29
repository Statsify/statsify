/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { COMMON_ERROR_STATUSES, DEFAULT_ERROR_STATUS, ValidationError } from "@orpc/server";
import { OpenAPIHandler } from "@orpc/openapi/node";
import { RequestLimitHandlerPlugin } from "@orpc/server/plugins";
import { STATUS_CODES, createServer } from "node:http";
import { commandsRouter } from "./commands/router.ts";
import { guildsRouter } from "./guilds/router.ts";
import { hypixelResourcesRouter } from "./hypixel-resources/router.ts";
import { os } from "./orpc.ts";
import { playersRouter } from "./players/router.ts";
import { sentryInterceptor } from "./sentry.ts";
import { searchRouter } from "./search/router.ts";
import { sessionsRouter } from "./sessions/router.ts";
import { skinsRouter } from "./skins/router.ts";
import { tagsRouter } from "./tags/router.ts";
import { ticketsRouter } from "./tickets/router.ts";
import { usersRouter } from "./users/router.ts";
import { homeRouter } from "./home/router.ts";
import type { AppContext } from "./orpc.ts";
import { playerLeaderboardsRouter } from "./players/leaderboards.ts";
import { guildLeaderboardsRouter } from "./guilds/leaderboards.ts";

const BODY_LIMIT = 5_000_000;
const KEEP_ALIVE_TIMEOUT = 72_000;

const router = os.router({
  commands: commandsRouter,
  guilds: guildsRouter,
  hypixelResources: hypixelResourcesRouter,
  players: playersRouter,
  leaderboards: {
    guilds: guildLeaderboardsRouter,
    players: playerLeaderboardsRouter,
  },
  search: searchRouter,
  sessions: sessionsRouter,
  skins: skinsRouter,
  tags: tagsRouter,
  tickets: ticketsRouter,
  users: usersRouter,
  home: homeRouter,
});

const handler = new OpenAPIHandler(router, {
  plugins: [new RequestLimitHandlerPlugin({ maxBodySize: BODY_LIMIT })],
  interceptors: [sentryInterceptor],
  errorResponseBodyEncoder: (error) => {
    if (error.defined) return error.toJSON();

    const statusCode =
      (COMMON_ERROR_STATUSES as Record<string, number>)[error.code] ?? DEFAULT_ERROR_STATUS;
    const body = { statusCode, error: STATUS_CODES[statusCode] };

    if (error.cause instanceof ValidationError) {
      return { ...body, message: error.cause.issues.map(formatIssue) };
    }

    return { ...error.data, ...body, message: error.message };
  },
});

export function createApp(ctx: AppContext) {
  const server = createServer(async (request, response) => {
    const { matched } = await handler.handle(request, response, {
      context: { ...ctx, request, response },
    });

    if (matched) return;

    response.writeHead(404, { "content-type": "application/json; charset=utf-8" });
    response.end(
      JSON.stringify({
        statusCode: 404,
        error: STATUS_CODES[404],
        message: `Route ${request.method}:${request.url} not found`,
      })
    );
  });

  server.keepAliveTimeout = KEEP_ALIVE_TIMEOUT;

  return server;
}

function formatIssue({ path = [], message }: ValidationError["issues"][number]) {
  if (path.length === 0) return message;

  const keys = path.map((segment) => (typeof segment === "object" ? segment.key : segment));

  return `${keys.join(".")}: ${message}`;
}
