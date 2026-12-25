/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { setTimeout } from "node:timers/promises";
import type { AppContext } from "../orpc.ts";
import { type HealthCheck, HealthStatus } from "@statsify/contract";

const PING_TIMEOUT = 2000;

async function ping(check: (signal: AbortSignal) => Promise<unknown>) {
  const controller = new AbortController();

  try {
    await Promise.race([
      check(controller.signal),
      setTimeout(PING_TIMEOUT, undefined, { signal: controller.signal }).then(() => {
        throw new Error();
      }),
    ]);
  } finally {
    controller.abort();
  }
}

export async function healthcheck(ctx: AppContext): Promise<HealthCheck<HealthStatus>> {
  const [mongo, redis] = await Promise.allSettled([
    ping(() => ctx.mongo.db!.admin().ping()),
    ping(() => ctx.redis.ping()),
  ]);

  return {
    mongo: { status: mongo.status === "fulfilled" ? HealthStatus.Up : HealthStatus.Down },
    redis: { status: redis.status === "fulfilled" ? HealthStatus.Up : HealthStatus.Down },
  };
}
