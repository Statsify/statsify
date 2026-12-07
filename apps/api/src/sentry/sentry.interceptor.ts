/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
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

  Sentry.setContext("request", {
    url: url.pathname,
    method: request.method,
    headers: request.headers,
  });

  let transaction: ReturnType<Sentry.Hub["startTransaction"]> | undefined;

  if (!url.pathname.includes("/skin")) {
    transaction = Sentry.startTransaction({
      op: "request",
      name: `${request.method} ${url.pathname}`,
    });

    Sentry.configureScope((scope) => scope.setSpan(transaction));
  }

  try {
    const response = await next();
    transaction?.finish();
    return response;
  } catch (err) {
    if (err instanceof ORPCError && err.code !== "INTERNAL_SERVER_ERROR") {
      transaction?.finish();
      throw err;
    }

    logger.error(err);
    transaction?.setHttpStatus(500);
    transaction?.finish();

    throw err;
  }
};
