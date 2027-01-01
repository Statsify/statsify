/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { nodeProfilingIntegration } from "@sentry/profiling-node";
import { profilingOptions, sentryOptions } from "@statsify/logger/sentry";

Sentry.init({
  ...(await sentryOptions("api")),
  ...(await profilingOptions("api")),
  integrations: (integrations) => [
    ...integrations.filter((integration) => integration.name !== "Redis"),
    Sentry.pinoIntegration(),
    Sentry.httpIntegration({
      ignoreIncomingRequests: (urlPath) => urlPath.startsWith("/healthz"),
    }),
    nodeProfilingIntegration(),
    Sentry.nodeRuntimeMetricsIntegration(),
  ],
  strictTraceContinuation: true,
});
