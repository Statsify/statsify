/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { createLogger } from "./logger.ts";

export type RequestOutcome = "success" | "message" | "error";

export interface RequestAttributes {
  "http.request.method"?: string;
  "http.route"?: string;
  "http.response.status_code"?: number;
  "statsify.outcome"?: RequestOutcome;
  "statsify.duration_ms"?: number;
}

const taggedAttributes = new Set<keyof RequestAttributes>(["http.route", "statsify.outcome"]);

// Error events only get tags, and Sentry drops tag keys over 32 characters
export const tagRequestAttributes = (keys: (keyof RequestAttributes)[]) => {
  for (const key of keys) taggedAttributes.add(key);
};

const logger = createLogger("@statsify/logger").child({ context: "Event" });

const consoleLogger = logger.child({});
Sentry.pinoIntegration.untrackLogger(consoleLogger);

const processScope = Sentry.getIsolationScope();

export const setRequestAttributes = (attributes: RequestAttributes) => {
  const scope = Sentry.getIsolationScope();

  if (scope === processScope) return;

  const values: Record<string, string | number | boolean> = {};
  const tags: Record<string, string | number | boolean> = {};

  for (const [key, value] of Object.entries(attributes)) {
    if (value !== undefined) values[key] = value;
  }

  for (const key of taggedAttributes) {
    const value = attributes[key];
    if (value !== undefined) tags[key] = value;
  }

  scope.setAttributes(values);
  if (Object.keys(tags).length > 0) scope.setTags(tags);
};

export const getRequestAttributes = (): RequestAttributes => ({
  ...Sentry.getIsolationScope().getScopeData().attributes,
});

export const setDefaultOutcome = (outcome: RequestOutcome) =>
  setRequestAttributes({
    "statsify.outcome": getRequestAttributes()["statsify.outcome"] ?? outcome,
  });

export const captureRecoveredError = (error: unknown) => {
  consoleLogger.warn(error);
  Sentry.captureException(error);
};

export const recordError = (error: unknown) => {
  setRequestAttributes({ "statsify.outcome": "error" });
  consoleLogger.error(error);
};

export const emitRequestEvent = (message: string, duration: number) => {
  const attributes = getRequestAttributes();
  const outcome = attributes["statsify.outcome"] ?? "success";

  logger[outcome === "error" ? "error" : "info"](
    {
      ...attributes,
      "statsify.outcome": outcome,
      "statsify.duration_ms": Math.round(duration),
    },
    message
  );
};

export const withRequestEvent = (
  request: () => unknown,
  getMessage: (attributes: RequestAttributes) => string
) =>
  Sentry.withIsolationScope(async () => {
    const start = performance.now();

    try {
      await request();
    } catch (error) {
      recordError(error);
    }

    emitRequestEvent(getMessage(getRequestAttributes()), performance.now() - start);
  });
