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
} from "@statsify/logger";
import { HEALTH_CHECK_PATH } from "./health-check.ts";
import type { Context } from "../orpc.ts";
import type { StandardHandlerRoutingInterceptor } from "@orpc/server/standard";

const getOutcome = (status: number): RequestOutcome => {
  if (status >= 500) return "error";
  if (status >= 400) return "message";
  return "success";
};

export const requestEventInterceptor: StandardHandlerRoutingInterceptor<Context> = ({
  context: { request, response },
  next,
}) => {
  if (request.url?.startsWith(HEALTH_CHECK_PATH)) return next();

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

    return next();
  });
};
