/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { config } from "@statsify/config";
import { init, pinoIntegration, type NodeOptions } from "@sentry/node";

type SentryApp<
  Suffix extends string,
  Key = Parameters<typeof config>[0],
> = Key extends `sentry.${infer App}${Suffix}` ? App : never;

init();

export const sentryOptions = async (app: SentryApp<"Dsn">): Promise<NodeOptions> => {
  const environment = await config("environment");
  const dsn = await config(`sentry.${app}Dsn`, { required: false });
  const tracesSampleRate = dsn
    ? await config(`sentry.${app}TracesSampleRate`, { default: 1 })
    : undefined;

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
    tracesSampleRate: tracesSampleRate,
    tracePropagationTargets: [],
    environment,
    integrations: [pinoIntegration()],
  } satisfies NodeOptions;
};

export const profilingOptions = async (app: SentryApp<"ProfileSessionSampleRate">) =>
  ({
    profileSessionSampleRate: await config(`sentry.${app}ProfileSessionSampleRate`, {
      default: 1,
    }),
    profileLifecycle: "trace",
  }) satisfies NodeOptions;
