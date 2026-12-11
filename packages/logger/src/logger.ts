/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import chalk from "chalk";
import { config } from "@statsify/config";
import { formatDate } from "date-fns";
import { inspect } from "node:util";

const LOG_LEVELS = ["log", "error", "warn", "debug", "verbose", "fatal"] as const;

type LogLevel = (typeof LOG_LEVELS)[number];

export const STATUS_COLORS = {
  debug: 0xc700e7,
  warn: 0xfab627,
  error: 0xcd1820,
  info: 0x6469f5,
  success: 0x36d494,
  fatal: 0x81181a,
} as const;

const ColorByLogLevel: Record<LogLevel, number> = {
  debug: STATUS_COLORS.debug,
  warn: STATUS_COLORS.warn,
  error: STATUS_COLORS.error,
  verbose: STATUS_COLORS.info,
  log: STATUS_COLORS.success,
  fatal: STATUS_COLORS.fatal,
};

const SentryLogByLogLevel: Record<LogLevel, typeof Sentry.logger.info> = {
  debug: Sentry.logger.debug,
  warn: Sentry.logger.warn,
  error: Sentry.logger.error,
  verbose: Sentry.logger.trace,
  log: Sentry.logger.info,
  fatal: Sentry.logger.fatal,
};

const isProduction = (await config("environment")) === "prod";

const isErrorLevel = (level: LogLevel) => level === "error" || level === "fatal";

const format = (message: unknown) => {
  if (typeof message === "string") return message;
  if (message instanceof Error) return message.stack ?? String(message);
  return inspect(message, { depth: 3, breakLength: Infinity, compact: true });
};

export class Logger {
  private static lastTimeStampAt?: number;

  readonly #context: string;

  constructor(context = "Default") {
    this.#context = context;
  }

  log(message: unknown) {
    this.#write("log", message);
  }

  error(message: unknown) {
    this.#write("error", message);
  }

  warn(message: unknown) {
    this.#write("warn", message);
  }

  debug(message: unknown) {
    this.#write("debug", message);
  }

  verbose(message: unknown) {
    this.#write("verbose", message);
  }

  fatal(message: unknown) {
    this.#write("fatal", message);
  }

  #write(level: LogLevel, message: unknown) {
    const text = format(message);

    if (message instanceof Error && isErrorLevel(level)) {
      const span = Sentry.getActiveSpan();
      if (span) Sentry.getRootSpan(span).setStatus({ code: 2, message: "internal_error" });

      Sentry.captureException(message);
    }

    this.#print(level, text);

    SentryLogByLogLevel[level](message instanceof Error ? message.message : text, {
      context: this.#context,
      ...(message instanceof Error ? { "error.type": message.name } : {}),
    });
  }

  #print(level: LogLevel, text: string) {
    const icon = chalk.bold(isErrorLevel(level) ? "📉" : "📈");
    const context = chalk.hex(ColorByLogLevel[level].toString(16))(this.#context);
    const time = chalk.gray(`${Logger.#getTimeStamp()}${isProduction ? "" : "ms"}`);

    process[isErrorLevel(level) ? "stderr" : "stdout"].write(
      `${icon} ${context} ${time} ${text}\n`
    );
  }

  static #getTimeStamp() {
    if (isProduction) return formatDate(new Date(), "h:mma");

    const now = Date.now();

    if (!Logger.lastTimeStampAt) {
      Logger.lastTimeStampAt = now;
      return 0;
    }

    const diff = now - Logger.lastTimeStampAt;
    Logger.lastTimeStampAt = now;

    return diff;
  }
}

if (import.meta.vitest) {
  const { suite, it, expect, vi } = import.meta.vitest;

  for (const logLevel of LOG_LEVELS) {
    suite(`logging of ${logLevel}`, () => {
      it(`should ${logLevel}`, () => {
        const logger = new Logger(logLevel);

        Logger["lastTimeStampAt"] = 0;

        const mock = vi.fn();

        process.stdout.write = mock;
        process.stderr.write = mock;

        logger[logLevel]("message");

        expect(mock).toHaveBeenCalledOnce();
      });
    });
  }
}
