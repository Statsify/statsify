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
import { authRouter } from "#auth";
import { commandsRouter } from "#commands";
import { guildRouter } from "#guild";
import { hypixelResourcesRouter } from "#hypixel-resources";
import { os } from "./orpc.ts";
import { playerRouter } from "#player";
import { sentryInterceptor } from "#sentry";
import { sessionRouter } from "#session";
import { skinRouter } from "#skin";
import { userRouter } from "#user";
import { homeRouter } from "./home/home.router.ts";
import type { ErrorResponse } from "@statsify/api-client";
import type { Connections, Services } from "./orpc.ts";

const BODY_LIMIT = 5_000_000;
const KEEP_ALIVE_TIMEOUT = 72_000;

const router = os.router({
  auth: authRouter,
  commands: commandsRouter,
  guild: guildRouter,
  hypixelResources: hypixelResourcesRouter,
  player: playerRouter,
  session: sessionRouter,
  skin: skinRouter,
  user: userRouter,
  home: homeRouter,
});

const handler = new OpenAPIHandler(router, {
  plugins: [new RequestLimitHandlerPlugin({ maxBodySize: BODY_LIMIT })],
  interceptors: [sentryInterceptor],
  errorResponseBodyEncoder: (error): ErrorResponse => {
    const statusCode =
      (COMMON_ERROR_STATUSES as Record<string, number | undefined>)[error.code] ??
      DEFAULT_ERROR_STATUS;
    const body = { statusCode, error: STATUS_CODES[statusCode] };

    if (error.cause instanceof ValidationError) {
      return { ...body, message: error.cause.issues.map(formatIssue) };
    }

    return { ...error.data, ...body, message: error.message };
  },
});

export function createApp(services: Services, connections: Connections) {
  const server = createServer(
    (request, response) =>
      void (async () => {
        const { matched } = await handler.handle(request, response, {
          context: { ...services, ...connections, request, response },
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
      })()
  );

  server.keepAliveTimeout = KEEP_ALIVE_TIMEOUT;

  return server;
}

function formatIssue({ path = [], message }: ValidationError["issues"][number]) {
  if (path.length === 0) return message;

  const keys = path.map((segment) => (typeof segment === "object" ? segment.key : segment));

  return `${keys.join(".")}: ${message}`;
}
