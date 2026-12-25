/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { HealthStatus, type HealthCheck } from "@statsify/contract";
import { os } from "../orpc.ts";
import { healthcheck } from "./service.ts";

const VERSION = process.env.SENTRY_RELEASE || "dev";

export const homeRouter = os.home.router({
  root: os.home.root.handler(() => ({
    version: VERSION,
    uptime: Math.floor(process.uptime()),
  })),

  health: os.home.health.handler(async ({ context }) => {
    const health = await healthcheck(context);
    const isHealthy =
      health.mongo.status === HealthStatus.Up && health.redis.status === HealthStatus.Up;

    if (isHealthy) {
      return { status: 200, body: health as HealthCheck<typeof HealthStatus.Up> };
    }

    return { status: 503, body: health };
  }),
});
