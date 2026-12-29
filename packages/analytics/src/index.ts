/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { config } from "@statsify/config";
import { createHmac } from "node:crypto";
import { type RequestOutcome, createLogger } from "@statsify/logger";
import { PostHog } from "posthog-node";

const EU_HOST = "https://eu.i.posthog.com";

const logger = createLogger("@statsify/analytics");

interface AnalyticsEvents {
  "bot started": {
    server_count?: number;
    user_install_count?: number;
  };
  "command finished": {
    command: string;
    outcome: RequestOutcome;
    duration_ms: number;
    locale: string;
    discord_locale?: string;
    message_reason?: string;
    tier?: string;
    verified?: boolean;
  };
  "account verified": {
    locale: string;
  };
}

interface CaptureOptions<E extends keyof AnalyticsEvents> {
  event: E;
  properties: AnalyticsEvents[E];
  serverId?: string;
}

const runOutsideRequest = AsyncLocalStorage.snapshot();

async function createAnalytics() {
  const apiKey = await config("posthog.apiKey", { required: false });

  if (!apiKey) return;

  const hashSecret = (await config("posthog.hashSecret"))!;

  const client = new PostHog(apiKey, { host: EU_HOST });

  client.on("error", (error) => logger.warn(error));

  const hash = (id: string) => createHmac("sha256", hashSecret).update(id).digest("hex");

  const capture = <E extends keyof AnalyticsEvents>({
    event,
    properties,
    serverId,
  }: CaptureOptions<E>) =>
    // posthog-node's batch timer keeps the Sentry request that started it
    runOutsideRequest(() =>
      client.capture({
        event,
        properties: { ...properties, server_id: serverId && hash(serverId) },
      })
    );

  return { capture };
}

export const analytics = await createAnalytics();
