/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { config } from "@statsify/config";
import type { NodeOptions } from "@sentry/node";

type SentryApp<
  Suffix extends string,
  Key = Parameters<typeof config>[0],
> = Key extends `sentry.${infer App}${Suffix}` ? App : never;

export const sentryOptions = async (app: SentryApp<"Dsn">) => {
  const dsn = (await config(`sentry.${app}Dsn`, { required: false })) ?? process.env.SENTRY_DSN;

  return {
    dsn,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { deny: ["ip", "forwarded"] } },
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
    },
    tracesSampleRate: dsn
      ? await config(`sentry.${app}TracesSampleRate`, { default: 1 })
      : undefined,
    tracePropagationTargets: [],
    environment: await config("environment"),
  } satisfies NodeOptions;
};

export const profilingOptions = async (app: SentryApp<"ProfileSessionSampleRate">) =>
  ({
    profileSessionSampleRate: await config(`sentry.${app}ProfileSessionSampleRate`, {
      default: 1,
    }),
    profileLifecycle: "trace",
  }) satisfies NodeOptions;
