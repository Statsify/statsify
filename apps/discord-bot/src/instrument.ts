/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { config } from "@statsify/config";
import { nodeProfilingIntegration } from "@sentry/profiling-node";
import { profilingOptions, redactInteractionTokens, sentryOptions } from "@statsify/logger/sentry";

// Init even without a DSN so withIsolationScope forks instead of sharing one
Sentry.init({
  ...(await sentryOptions("discordBot")),
  ...(await profilingOptions("discordBot")),
  ...redactInteractionTokens,
  tracePropagationTargets: [await config("apiClient.route")],
  integrations: [
    // Each interaction starts its own root span, and the healthcheck needs none
    Sentry.httpIntegration({ ignoreIncomingRequests: () => true }),
    nodeProfilingIntegration(),
    Sentry.nodeRuntimeMetricsIntegration(),
  ],
});
