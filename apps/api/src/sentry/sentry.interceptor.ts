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

export const sentryInterceptor: StandardHandlerInterceptor<Context> = async (options) => {
  const { request } = options.context;
  const url = new URL(`https://statsify.net${request.url}`);

  Sentry.setContext("request", {
    url: url.pathname,
    method: request.method,
    headers: request.headers,
  });

  let transaction: Sentry.Transaction | undefined;

  if (!url.pathname.includes("/skin")) {
    // oxlint-disable-next-line no-deprecated
    transaction = Sentry.startTransaction({
      op: "request",
      name: `${request.method} ${url.pathname}`,
    });

    // oxlint-disable-next-line no-deprecated
    Sentry.getCurrentScope().setSpan(transaction);
  }

  try {
    const response = await options.next();
    transaction?.end();
    return response;
  } catch (err) {
    if (err instanceof ORPCError && err.code !== "INTERNAL_SERVER_ERROR") {
      transaction?.end();
      throw err;
    }

    logger.error(err);

    if (transaction) {
      Sentry.setHttpStatus(transaction, 500);
      transaction.end();
    }

    throw err;
  }
};
