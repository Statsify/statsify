/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/nestjs";
import { nodeProfilingIntegration } from "@sentry/profiling-node";
import { sentryOptions } from "@statsify/logger/sentry";

const options = await sentryOptions("sentry.apiDsn");

// Init even without a DSN so withIsolationScope forks instead of sharing one
Sentry.init({
  ...options,
  // Redis spans each command, so a player save gets one per leaderboard
  integrations: (integrations) => [
    ...integrations.filter((integration) => integration.name !== "Redis"),
    Sentry.httpIntegration({
      ignoreIncomingRequests: (urlPath) => urlPath.startsWith("/healthz"),
    }),
    nodeProfilingIntegration(),
  ],
  // Only sampled traces get profiled, so tracesSampleRate still sets the volume
  profileLifecycle: "trace",
  // userInfo doesn't cover the client IP headers
  dataCollection: {
    ...options.dataCollection,
    httpHeaders: { request: { deny: ["ip", "forwarded"] } },
  },
  tracePropagationTargets: [],
  strictTraceContinuation: true,
});
