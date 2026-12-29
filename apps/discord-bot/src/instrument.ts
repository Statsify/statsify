/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { discordSentryOptions } from "@statsify/discord/sentry";
import { nodeProfilingIntegration } from "@sentry/profiling-node";
import { profilingOptions } from "@statsify/logger/sentry";

Sentry.init({
  ...(await discordSentryOptions("discordBot")),
  ...(await profilingOptions("discordBot")),
  integrations: [
    Sentry.pinoIntegration(),
    Sentry.httpIntegration({ ignoreIncomingRequests: () => true }),
    nodeProfilingIntegration(),
    Sentry.nodeRuntimeMetricsIntegration(),
  ],
});
