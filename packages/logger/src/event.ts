/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { Logger, failRootSpan } from "./logger.ts";

export type RequestOutcome = "success" | "message" | "error";

// Sentry doesn't scrub these: no Discord usernames, API keys or message content.
// Each app adds its own keys to this interface beside the code that sets them
export interface RequestAttributes {
  "http.request.method"?: string;
  "http.route"?: string;
  "http.response.status_code"?: number;
  "error.type"?: string;
  "error.message"?: string;
  "statsify.error.code"?: string | number;
  "statsify.error.retryable"?: boolean;
  "statsify.outcome"?: RequestOutcome;
  "statsify.duration_ms"?: number;
}

type TagAttribute = {
  [K in keyof RequestAttributes]-?: NonNullable<RequestAttributes[K]> extends unknown[] ? never : K;
}[keyof RequestAttributes];

const taggedAttributes = new Set<TagAttribute>(["http.route", "statsify.outcome"]);

// Error events only get tags, and Sentry drops tag keys over 32 characters
export const tagRequestAttributes = (keys: TagAttribute[]) => {
  for (const key of keys) taggedAttributes.add(key);
};

type CountAttribute = {
  [K in keyof RequestAttributes]-?: NonNullable<RequestAttributes[K]> extends number ? K : never;
}[keyof RequestAttributes];

type ListAttribute = {
  [K in keyof RequestAttributes]-?: NonNullable<RequestAttributes[K]> extends unknown[] ? K : never;
}[keyof RequestAttributes];

const logger = new Logger("Event");

const processScope = Sentry.getIsolationScope();

export const setRequestAttributes = (attributes: RequestAttributes) => {
  const scope = Sentry.getIsolationScope();
  if (scope === processScope) return;

  const values: Record<string, string | number | boolean | string[] | number[]> = {};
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

const removeRequestAttribute = (key: keyof RequestAttributes) =>
  Sentry.getIsolationScope().removeAttribute(key);

export const getRequestAttributes = () =>
  Sentry.getIsolationScope().getScopeData().attributes as RequestAttributes;

export const setDefaultOutcome = (outcome: RequestOutcome) =>
  setRequestAttributes({
    "statsify.outcome": getRequestAttributes()["statsify.outcome"] ?? outcome,
  });

export const appendRequestAttribute = <K extends ListAttribute>(
  key: K,
  value: NonNullable<RequestAttributes[K]>[number]
) => setRequestAttributes({ [key]: [...(getRequestAttributes()[key] ?? []), value] });

export const incrementRequestAttributes = (counts: Partial<Record<CountAttribute, number>>) => {
  const attributes = getRequestAttributes();

  setRequestAttributes(
    Object.fromEntries(
      Object.entries(counts).map(([key, count]) => [
        key,
        (attributes[key as CountAttribute] ?? 0) + count,
      ])
    )
  );
};

type ErrorDetails = { code?: string | number; retryable?: boolean };

export const isRetryableStatus = (status: number | undefined) =>
  status === undefined || status === 429 || status >= 500;

const setErrorDetails = (error: unknown, details: ErrorDetails) => {
  const code =
    details.code ??
    (error instanceof Error &&
    "code" in error &&
    (typeof error.code === "number" || typeof error.code === "string")
      ? error.code
      : undefined);

  const retryable =
    details.retryable ??
    (error instanceof Error && "retryable" in error && typeof error.retryable === "boolean"
      ? error.retryable
      : undefined);

  if (code === undefined) removeRequestAttribute("statsify.error.code");
  if (retryable === undefined) removeRequestAttribute("statsify.error.retryable");

  setRequestAttributes({
    "error.type": error instanceof Error ? error.name : typeof error,
    "error.message": error instanceof Error ? error.message : String(error),
    "statsify.error.code": code,
    "statsify.error.retryable": retryable,
  });
};

export const setErrorAttributes = (error: unknown, details: ErrorDetails = {}) => {
  failRootSpan();
  setErrorDetails(error, details);
  setRequestAttributes({ "statsify.outcome": "error" });
};

export const captureRequestError = (error: unknown, details: ErrorDetails = {}) => {
  setErrorAttributes(error, details);
  Sentry.captureException(error);
};

export const captureRecoveredError = (error: unknown, details: ErrorDetails = {}) => {
  setErrorDetails(error, details);
  Sentry.captureException(error);
};

export const recordError = (error: unknown) => {
  logger.print("error", error);
  captureRequestError(error);
};

export const emitRequestEvent = (message: string, duration: number) => {
  const attributes = getRequestAttributes();
  const outcome = attributes["statsify.outcome"] ?? "success";

  logger[outcome === "error" ? "error" : "log"](message, {
    ...attributes,
    "statsify.outcome": outcome,
    "statsify.duration_ms": Math.round(duration),
  });

  return outcome;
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

    return emitRequestEvent(getMessage(getRequestAttributes()), performance.now() - start);
  });
