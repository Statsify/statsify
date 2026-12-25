/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { HEALTH_CHECK_PATH } from "./sentry/health-check.ts";
import { ORPCInstrumentation } from "@orpc/opentelemetry";
import { nodeProfilingIntegration } from "@sentry/profiling-node";
import { registerInstrumentations } from "@opentelemetry/instrumentation";
import { profilingOptions, sentryOptions } from "@statsify/logger/sentry";

const options = await sentryOptions("api");

Sentry.init({
  ...options,
  ...(await profilingOptions("api")),
  integrations: (integrations) => [
    ...integrations.filter((integration) => integration.name !== "Redis"),
    Sentry.pinoIntegration(),
    Sentry.httpIntegration({
      ignoreIncomingRequests: (urlPath) => urlPath.startsWith(HEALTH_CHECK_PATH),
    }),
    nodeProfilingIntegration(),
    Sentry.nodeRuntimeMetricsIntegration(),
  ],
  ignoreSpans: [/^(?:OPTIONS|HEAD) /, `GET ${HEALTH_CHECK_PATH}`],
  // oRPC copies an unmatched request's query string, API key included, into url.path
  beforeSendSpan: (span) => {
    const path = span.attributes["url.path"];
    if (typeof path === "string") span.attributes["url.path"] = path.split("?")[0];
    return span;
  },
  strictTraceContinuation: true,
  enableOpenTelemetrySetup: Boolean(options.dsn),
});

if (options.dsn) {
  registerInstrumentations({
    instrumentations: [new ORPCInstrumentation({ propagation: false })],
  });
}
