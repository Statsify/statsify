/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { Logger } from "@statsify/logger";
import { ORPCError } from "@orpc/server";
import { URL } from "node:url";
import type { Context } from "../orpc.ts";
import type { StandardHandlerInterceptor } from "@orpc/server/standard";

const logger = new Logger("SentryInterceptor");

export const sentryInterceptor: StandardHandlerInterceptor<Context> = async ({
  context: { request },
  next,
}) => {
  const url = new URL(`https://statsify.net${request.url}`);
  const span = Sentry.getActiveSpan();

  if (span) Sentry.updateSpanName(Sentry.getRootSpan(span), `${request.method} ${url.pathname}`);

  Sentry.setContext("request", {
    url: url.pathname,
    method: request.method,
  });

  try {
    return await next();
  } catch (err) {
    if (err instanceof ORPCError && err.code !== "INTERNAL_SERVER_ERROR") throw err;

    logger.error(err);

    throw err;
  }
};
