/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { Logger, captureError } from "./logger.ts";

export type RequestOutcome = "success" | "message" | "error";

// Sentry doesn't scrub these: no Discord usernames, API keys or message content
export type RequestAttributes = {
  "discord.interaction.type"?: string;
  "discord.interaction.ack_ms"?: number;
  "discord.gateway.event"?: string;
  "discord.command"?: string;
  "discord.guild.id"?: string;
  "discord.locale"?: string;
  "http.request.method"?: string;
  "http.route"?: string;
  "http.response.status_code"?: number;
  "hypixel.request.count"?: number;
  "hypixel.request.duration_ms"?: number;
  "hypixel.response.status_codes"?: number[];
  "hypixel.ratelimit.remaining"?: number;
  "error.type"?: string;
  "error.message"?: string;
  "statsify.error.code"?: string | number;
  "statsify.error.retryable"?: boolean;
  "statsify.outcome"?: RequestOutcome;
  "statsify.duration_ms"?: number;
  "statsify.user.tier"?: string;
  "statsify.user.uuid"?: string;
  "statsify.mode"?: string;
  "statsify.submode"?: string;
  "statsify.api.client"?: string;
  "statsify.api.role"?: string;
  "statsify.api.ratelimit.limit"?: number;
  "statsify.api.ratelimit.used"?: number;
  "statsify.player"?: string;
  "statsify.player.tag"?: string;
  "statsify.guild"?: string;
  "statsify.guild.tag"?: string;
  "statsify.guild.members.unresolved"?: number;
  "statsify.cache.level"?: string;
  "statsify.cache.hit"?: boolean;
  "statsify.verify.code"?: "existing" | "created";
  "statsify.premium.change"?: string[];
  "statsify.leaderboard.count"?: number;
  "statsify.leaderboard.member_limit"?: number;
};

// Error events only get tags, and Sentry drops tag keys over 32 characters
const TAGGED_ATTRIBUTES = [
  "discord.command",
  "discord.guild.id",
  "discord.locale",
  "http.route",
  "statsify.user.tier",
  "statsify.user.uuid",
  "statsify.mode",
  "statsify.submode",
  "statsify.outcome",
  "statsify.api.client",
  "statsify.api.role",
  "statsify.player",
  "statsify.player.tag",
  "statsify.guild",
  "statsify.guild.tag",
  "statsify.cache.hit",
] satisfies (keyof RequestAttributes)[];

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

  for (const key of TAGGED_ATTRIBUTES) {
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

export const setErrorAttributes = (error: unknown, details: ErrorDetails = {}) => {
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
    "statsify.outcome": "error",
    "error.type": error instanceof Error ? error.name : typeof error,
    "error.message": error instanceof Error ? error.message : String(error),
    "statsify.error.code": code,
    "statsify.error.retryable": retryable,
  });
};

export const captureRequestError = (error: unknown, details: ErrorDetails = {}) => {
  setErrorAttributes(error, details);
  captureError(error);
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
