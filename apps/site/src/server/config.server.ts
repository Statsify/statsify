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
  redisUrl: string;
  // Absolute URLs are built from this, never from `Host` or forwarded headers.
  publicUrl: string;
  indexable: boolean;
  // The site's own Statsify API key, never the bot's.
  apiKey: string;
  sentryDsn?: string;
  turnstileSiteKey: string;
  turnstileSecretKey: string;
  // An empty client ID turns login off.
  discordClientId: string;
  tracesSampleRate: number;
  environment: string;
  renderWorkers: number;
}

const TEST_CONFIG: SiteConfig = {
  apiRoute: "http://localhost:3000",
  redisUrl: "redis://localhost:6379",
  publicUrl: "http://localhost:7828",
  indexable: true,
  apiKey: "",
  turnstileSiteKey: "",
  turnstileSecretKey: "",
  discordClientId: "",
  tracesSampleRate: 1,
  environment: "dev",
  renderWorkers: 2,
};

let loaded: Promise<SiteConfig> | undefined;

export function siteConfig(): Promise<SiteConfig> {
  loaded ??= load();
  return loaded;
}

async function load(): Promise<SiteConfig> {
  if (process.env.VITEST) return TEST_CONFIG;

  const [
    apiRoute,
    redisUrl,
    publicUrl,
    indexable,
    apiKey,
    turnstileSiteKey,
    turnstileSecretKey,
    discordClientId,
    sentryDsn,
    tracesSampleRate,
    environment,
    renderWorkers,
  ] = await Promise.all([
    config("apiClient.route", { default: "http://localhost:3000" }),
    config("database.redisUrl", { default: "redis://localhost:6379" }),
    config("site.publicUrl", { required: false }),
    config("site.indexable", { required: false }),
    config("site.apiKey", { required: false }),
    config("site.turnstile.siteKey", { required: false }),
    config("site.turnstile.secretKey", { required: false }),
    config("site.discordLogin.clientId", { required: false }),
    config("sentry.siteDsn", { required: false }),
    config("sentry.siteTracesSampleRate", { required: false }),
    config("environment", { default: "prod" }),
    config("site.renderWorkers", { required: false }),
  ]);

  if (!apiKey && environment !== "dev")
    throw new Error("[site] site.apiKey must be set outside dev");

  return {
    apiRoute,
    redisUrl,
    publicUrl: getPublicUrl(publicUrl, environment),
    indexable: indexable ?? true,
    apiKey: apiKey ?? "",
    turnstileSiteKey: turnstileSiteKey ?? "",
    turnstileSecretKey: turnstileSecretKey ?? "",
    discordClientId: discordClientId ?? "",
    sentryDsn,
    tracesSampleRate: tracesSampleRate ?? 0.1,
    environment,
    renderWorkers: parseRenderWorkers(renderWorkers),
  };
}

const DEFAULT_RENDER_WORKERS = 2;

function getPublicUrl(url: string | undefined, environment: string): string {
  if (url) return url.replace(/\/$/, "");
  if (environment !== "dev")
    throw new Error("[site] site.publicUrl must be set outside dev, e.g. https://statsify.net");
  return "http://localhost:7828";
}

function parseRenderWorkers(value: unknown): number {
  if (value === undefined) return DEFAULT_RENDER_WORKERS;
  if (value === 1 || value === 2 || value === 3) return value;
  throw new Error(`[site] site.renderWorkers must be 1, 2 or 3, not ${JSON.stringify(value)}`);
}
