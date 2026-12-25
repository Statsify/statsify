/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import {
  type RequestOutcome,
  emitRequestEvent,
  getRequestAttributes,
  setRequestAttributes,
  tagRequestAttributes,
} from "@statsify/logger";
import { HEALTH_CHECK_PATH } from "./health-check.ts";
import type { Context } from "../orpc.ts";
import type { StandardHandlerRoutingInterceptor } from "@orpc/server/standard";

declare module "@statsify/logger" {
  interface RequestAttributes {
    "hypixel.request.count"?: number;
    "hypixel.request.duration_ms"?: number;
    "hypixel.response.status_codes"?: number[];
    "hypixel.ratelimit.remaining"?: number;
    "hypixel.slowest.endpoint"?: string;
    "hypixel.slowest.duration_ms"?: number;
    "statsify.api.client"?: string;
    "statsify.api.role"?: string;
    "statsify.api.ratelimit.limit"?: number;
    "statsify.api.ratelimit.used"?: number;
    "statsify.player.tag"?: string;
    "statsify.guild.tag"?: string;
    "statsify.guild.members.unresolved"?: number;
    "statsify.cache.level"?: string;
    "statsify.player.cache"?: "hit" | "live" | "fallback";
    "statsify.player.stale_ms"?: number;
    "statsify.guild.cache"?: "hit" | "live";
    "statsify.leaderboard.count"?: number;
    "statsify.leaderboard.member_limit"?: number;
  }
}

tagRequestAttributes([
  "statsify.api.client",
  "statsify.api.role",
  "statsify.player.tag",
  "statsify.guild.tag",
  "statsify.player.cache",
  "statsify.guild.cache",
]);

const getOutcome = (status: number): RequestOutcome => {
  if (status >= 500) return "error";
  if (status >= 400) return "message";
  return "success";
};

export const requestEventInterceptor: StandardHandlerRoutingInterceptor<Context> = (options) => {
  const { request, response } = options.context;
  if (request.url?.startsWith(HEALTH_CHECK_PATH)) return options.next();

  // Sentry's http integration gives each request its own scope, but only when a DSN is set
  const scope = Sentry.isEnabled()
    ? Sentry.getIsolationScope()
    : Sentry.getIsolationScope().clone();

  return Sentry.withIsolationScope(scope, () => {
    const start = performance.now();
    setRequestAttributes({ "http.request.method": request.method });

    // close can run in another request's async context
    response.once("close", () =>
      Sentry.withIsolationScope(scope, () => {
        const status = response.statusCode;
        const { "http.route": route, "statsify.outcome": outcome } = getRequestAttributes();

        setRequestAttributes(
          response.writableFinished
            ? {
                "http.response.status_code": status,
                "statsify.outcome": outcome ?? getOutcome(status),
              }
            : { "statsify.outcome": "error", "error.type": "RequestAborted" }
        );

        emitRequestEvent(
          [request.method, route].filter(Boolean).join(" "),
          performance.now() - start
        );
      })
    );

    return options.next();
  });
};
