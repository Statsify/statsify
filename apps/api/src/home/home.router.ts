/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { setTimeout } from "node:timers/promises";
import { os } from "../orpc.ts";

const VERSION = process.env.SENTRY_RELEASE || "dev";

export const homeRouter = os.home.router({
  root: os.home.root.handler(() => ({
    version: VERSION,
    uptime: Math.floor(process.uptime()),
  })),

  health: os.home.health.handler(async ({ context }) => {
    const [mongo, redis] = await Promise.allSettled([
      ping(() => context.mongo.db!.admin().ping()),
      ping(() => context.redis.ping()),
    ]);

    const isHealthy = mongo.status === "fulfilled" && redis.status === "fulfilled";

    if (isHealthy) {
      return {
        status: 200,
        body: { mongo: { status: "up" }, redis: { status: "up" } },
      };
    }

    return {
      status: 503,
      body: {
        mongo: { status: mongo.status === "fulfilled" ? "up" : "down" },
        redis: { status: redis.status === "fulfilled" ? "up" : "down" },
      },
    };
  }),
});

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
