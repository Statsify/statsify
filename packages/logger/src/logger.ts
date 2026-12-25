/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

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

const isProduction = (await config("environment")) === "prod";

export function createLogger(name: string) {
  return pino({
    name,
    level: "debug",
    ...(isProduction
      ? {}
      : {
          transport: {
            target: "pino-pretty",
            options: {
              colorize: true,
              translateTime: "SYS:mm/dd/yyyy hh:MM:ss TT",
            },
          },
        }),
  });
}

export type Logger = ReturnType<typeof createLogger>;
