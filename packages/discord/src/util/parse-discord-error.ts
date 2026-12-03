/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { isRetryableStatus } from "@statsify/logger";
import type { RestClient } from "tiny-discord";

export class DiscordAPIError extends Error {
  readonly code: number;
  readonly retryable?: boolean;

  constructor(message: string, code: number, retryable?: boolean) {
    super(message);
    this.code = code;
    this.retryable = retryable;
  }
}

export const parseDiscordResponse = <T>(response: RestClient.RequestResult): T => {
  if (response.headers["content-type"] !== "application/json") return null as T;

  // @ts-expect-error tiny-discord doesn't have a proper types yet
  if (response.status >= 200 && response.status < 300) return response.body.json as T;

  const body = response.body.json as Record<string, any>;

  let message = body.message;

  if (body.errors) {
    const error = parseDiscordError(body.errors);
    message += ` | ${error}`;
  }

  throw new DiscordAPIError(
    message,
    body.code,
    response.status === undefined ? undefined : isRetryableStatus(response.status)
  );
};

export const parseDiscordError = (error: any = {}, errorKey = ""): string => {
  if (typeof error.message === "string")
    return `${errorKey.length > 0 ? `${errorKey} - ${error.code}` : `${error.code}`}: ${
      error.message
    }`.trim();

  const entries = Object.entries(error) as [string, any][];
  let message = "";

  for (const [key, value] of entries) {
    let nextKey = key;

    if (key.startsWith("_")) {
      nextKey = errorKey;
    } else if (errorKey) {
      nextKey = Number.isNaN(+key) ? `${errorKey}.${key}` : `${errorKey}[${key}]`;
    }

    if (typeof value === "string") message += value;
    else if ("_errors" in value) {
      // Discord's api uses dangling underscores when reporting errors
      // oxlint-disable-next-line no-underscore-dangle
      for (const error of value._errors) { 
        message += parseDiscordError(error, nextKey);
      }
    }
    else message += parseDiscordError(value, nextKey);
  }

  return message;
};
