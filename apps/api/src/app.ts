/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import mongoose from "mongoose";
import {
  type AnyORPCError,
  COMMON_ERROR_STATUSES,
  DEFAULT_ERROR_STATUS,
  ValidationError,
} from "@orpc/server";
import { OpenAPIHandler } from "@orpc/openapi/node";
import { RequestLimitHandlerPlugin } from "@orpc/server/plugins";
import { STATUS_CODES, type ServerResponse, createServer } from "node:http";
import { authMiddleware, authRouter } from "#auth";
import { commandsRouter } from "#commands";
import { guildRouter } from "#guild";
import { hypixelResourcesRouter } from "#hypixel-resources";
import { os } from "./orpc.ts";
import { playerRouter } from "#player";
import { sentryInterceptor } from "#sentry";
import { sessionRouter } from "#session";
import { setTimeout } from "node:timers/promises";
import { skinRouter } from "#skin";
import { userRouter } from "#user";
import type { ErrorResponse } from "@statsify/api-client";
import type { RedisClient } from "#redis";
import type { Services } from "./orpc.ts";

const PING_TIMEOUT = 2000;
const BODY_LIMIT = 5e6;
// Node's 5 second default can close a connection the tunnel is about to reuse
const KEEP_ALIVE_TIMEOUT = 72_000;
// Compose sets an empty string when there's no tag, so `??` would never fall back.
const VERSION = process.env.SENTRY_RELEASE || "dev";

const router = os.use(authMiddleware).router({
  auth: authRouter,
  commands: commandsRouter,
  guild: guildRouter,
  hypixelResources: hypixelResourcesRouter,
  player: playerRouter,
  session: sessionRouter,
  skin: skinRouter,
  user: userRouter,
});

const handler = new OpenAPIHandler(router, {
  plugins: [new RequestLimitHandlerPlugin({ maxBodySize: BODY_LIMIT })],
  interceptors: [sentryInterceptor],
  errorResponseBodyEncoder: toErrorResponse,
});

export function createApp(services: Services, redis: RedisClient) {
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url!, "http://localhost");

    if (request.method === "GET" && pathname === "/") {
      return send(response, 200, { version: VERSION, uptime: Math.floor(process.uptime()) });
    }

    if (request.method === "GET" && pathname === "/healthz") {
      const [mongo, cache] = await Promise.allSettled([
        ping(() => mongoose.connection.db!.admin().ping()),
        ping(() => redis.ping()),
      ]);

      const healthy = mongo.status === "fulfilled" && cache.status === "fulfilled";

      return send(response, healthy ? 200 : 503, {
        status: healthy ? "ok" : "error",
        details: {
          mongo: { status: mongo.status === "fulfilled" ? "up" : "down" },
          redis: { status: cache.status === "fulfilled" ? "up" : "down" },
        },
      });
    }

    const { matched } = await handler.handle(request, response, {
      context: { ...services, request, response },
    });

    if (matched) return;

    send(response, 404, {
      statusCode: 404,
      error: STATUS_CODES[404],
      message: `Route ${request.method}:${request.url} not found`,
    });
  });

  server.keepAliveTimeout = KEEP_ALIVE_TIMEOUT;

  return server;
}

function send(response: ServerResponse, statusCode: number, body: object) {
  response.writeHead(statusCode, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

async function ping(check: () => Promise<unknown>) {
  await Promise.race([
    check(),
    setTimeout(PING_TIMEOUT).then(() => {
      throw new Error(`Ping timed out after ${PING_TIMEOUT}ms`);
    }),
  ]);
}

// oRPC's own error body would break the bot, which reads `message` and `statusCode`
function toErrorResponse(error: AnyORPCError): ErrorResponse {
  const statusCode =
    (COMMON_ERROR_STATUSES as Record<string, number>)[error.code] ?? DEFAULT_ERROR_STATUS;

  const body = { statusCode, error: STATUS_CODES[statusCode] };

  if (error.cause instanceof ValidationError) {
    return { ...body, message: error.cause.issues.map(formatIssue) };
  }

  return { ...error.data, ...body, message: error.message };
}

function formatIssue({ path = [], message }: ValidationError["issues"][number]) {
  if (path.length === 0) return message;

  const keys = path.map((segment) => (typeof segment === "object" ? segment.key : segment));
  return `${keys.join(".")}: ${message}`;
}
