/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { config } from "@statsify/config";

interface SiteConfig {
  apiRoute: string;
  // The site's own Statsify API key, never the bot's.
  apiKey: string;
  sentryDsn?: string;
  tracesSampleRate: number;
  environment: string;
}

const TEST_CONFIG: SiteConfig = {
  apiRoute: "http://localhost:3000",
  apiKey: "",
  tracesSampleRate: 1,
  environment: "dev",
};

let loaded: Promise<SiteConfig> | undefined;

export function siteConfig(): Promise<SiteConfig> {
  loaded ??= load();
  return loaded;
}

async function load(): Promise<SiteConfig> {
  if (process.env.VITEST) return TEST_CONFIG;

  const [apiRoute, apiKey, sentryDsn, tracesSampleRate, environment] = await Promise.all([
    config("apiClient.route", { default: "http://localhost:3000" }),
    config("site.apiKey", { required: false }),
    config("sentry.siteDsn", { required: false }),
    config("sentry.siteTracesSampleRate", { required: false }),
    config("environment", { default: "prod" }),
  ]);

  return {
    apiRoute,
    apiKey: apiKey ?? "",
    sentryDsn,
    tracesSampleRate: tracesSampleRate ?? 0.1,
    environment,
  };
}
