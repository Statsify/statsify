/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { ORPCError } from "@orpc/server";
import { getOpenAPIMeta } from "@orpc/openapi";
import { recordError, setRequestAttributes } from "@statsify/logger";
import type { Context } from "../orpc.ts";
import type { StandardHandlerInterceptor } from "@orpc/server/standard";

export const sentryInterceptor: StandardHandlerInterceptor<Context> = async ({
  context: { request },
  procedure,
  next,
}) => {
  const meta = getOpenAPIMeta(procedure);
  const route = meta?.path === undefined ? undefined : `${meta.prefix ?? ""}${meta.path}`;

  setRequestAttributes({ "http.route": route });

  const span = Sentry.getActiveSpan();

  if (span && route !== undefined) {
    Sentry.updateSpanName(Sentry.getRootSpan(span), `${request.method} ${route}`);
  }

  try {
    return await next();
  } catch (err) {
    if (err instanceof ORPCError && err.code !== "INTERNAL_SERVER_ERROR") throw err;

    recordError(err);
    throw err;
  }
};
