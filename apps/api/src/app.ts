/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import Fastify from "fastify";
import mongoose from "mongoose";
import {
  type AnyORPCError,
  COMMON_ERROR_STATUSES,
  DEFAULT_ERROR_STATUS,
  ValidationError,
} from "@orpc/server";
import { OpenAPIHandler } from "@orpc/openapi/fastify";
import { STATUS_CODES } from "node:http";
import { authMiddleware, authRouter } from "#auth";
import { commandsRouter } from "#commands";
import { guildRouter } from "#guild";
import { hypixelResourcesRouter } from "#hypixel-resources";
import { os } from "./orpc.js";
import { playerRouter } from "#player";
import { sentryInterceptor } from "#sentry";
import { sessionRouter } from "#session";
import { setTimeout } from "node:timers/promises";
import { skinRouter } from "#skin";
import { userRouter } from "#user";
import type { ErrorResponse } from "@statsify/api-client";
import type { RedisClient } from "#redis";
import type { Services } from "./orpc.js";

const PING_TIMEOUT = 2000;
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
  interceptors: [sentryInterceptor],
  errorResponseBodyEncoder: toErrorResponse,
});

export function createApp(services: Services, redis: RedisClient) {
  const app = Fastify({ bodyLimit: 5e6 });

  // Fastify answers 415 to badge uploads without a parser for their content type
  app.addContentTypeParser("image/png", { parseAs: "buffer" }, (_, body, done) => done(null, body));

  app.get("/", () => ({ version: VERSION, uptime: Math.floor(process.uptime()) }));

  app.get("/healthz", async (_, reply) => {
    const [mongo, cache] = await Promise.allSettled([
      ping(() => mongoose.connection.db!.admin().ping()),
      ping(() => redis.ping()),
    ]);

    const healthy = mongo.status === "fulfilled" && cache.status === "fulfilled";

    return reply.status(healthy ? 200 : 503).send({
      status: healthy ? "ok" : "error",
      details: {
        mongo: { status: mongo.status === "fulfilled" ? "up" : "down" },
        redis: { status: cache.status === "fulfilled" ? "up" : "down" },
      },
    });
  });

  app.all("/*", async (request, reply) => {
    const { matched } = await handler.handle(request, reply, {
      context: { ...services, request, reply },
    });

    if (matched) return reply;

    return reply.callNotFound();
  });

  return app;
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
