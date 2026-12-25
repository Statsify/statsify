/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { config } from "@statsify/config";
import pino from "pino";

export const STATUS_COLORS = {
  debug: 0xc700e7,
  warn: 0xfab627,
  error: 0xcd1820,
  info: 0x6469f5,
  success: 0x36d494,
  fatal: 0x81181a,
} as const;

const isDevelopment = (await config("environment")) === "dev";

const SPAN_STATUS_ERROR = 2;

export function createLogger(name: string) {
  return pino({
    name,
    level: "debug",
    hooks: {
      logMethod(args, method, level) {
        const [error] = args as unknown[];

        if (error instanceof Error && level >= pino.levels.values.error) {
          const span = Sentry.getActiveSpan();

          if (span) {
            Sentry.getRootSpan(span).setStatus({
              code: SPAN_STATUS_ERROR,
              message: "internal_error",
            });
          }

          Sentry.captureException(error);
        }

        method.apply(this, args);
      },
    },
    ...(isDevelopment
      ? {
          transport: {
            target: "pino-pretty",
            options: {
              colorize: true,
              translateTime: "SYS:mm/dd/yyyy hh:MM:ss TT",
            },
          },
        }
      : {}),
  });
}

export type Logger = ReturnType<typeof createLogger>;
