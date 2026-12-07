/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/tanstackstart-react";
import { onShutdown } from "./shutdown.server";
import { siteConfig } from "./config.server";

let ready: Promise<void> | undefined;

export function ensureServerSentry(): Promise<void> {
  ready ??= init();
  return ready;
}

export function captureServerError(error: unknown): void {
  console.error(error);
  Sentry.captureException(error);
}

async function init() {
  const { sentryDsn, environment, tracesSampleRate, apiRoute } = await siteConfig();
  if (!sentryDsn) return;
  Sentry.init({
    dsn: sentryDsn,
    environment,
    tracesSampleRate,
    tracePropagationTargets: [apiRoute],
    release: import.meta.env.VITE_SENTRY_RELEASE,
  });
  onShutdown(() => Sentry.close(1000));
}
