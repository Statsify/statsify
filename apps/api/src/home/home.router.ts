/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import mongoose from "mongoose";
import { setTimeout } from "node:timers/promises";
import { os } from "../orpc.ts";
import { redis } from "#redis";

const VERSION = process.env.SENTRY_RELEASE || "dev";

export const homeRouter = os.home.router({
  root: os.home.root.handler(() => ({
    version: VERSION,
    uptime: Math.floor(process.uptime()),
  })),

  health: os.home.health.handler(async () => {
    const [mongoPing, redisPing] = await Promise.allSettled([
      ping(() => mongoose.connection.db!.admin().ping()),
      ping(() => redis.ping()),
    ]);

    const isHealthy = mongoPing.status === "fulfilled" && redisPing.status === "fulfilled";

    if (isHealthy) {
      return {
        status: 200,
        body: { mongo: { status: "up" }, redis: { status: "up" } },
      };
    }

    return {
      status: 503,
      body: {
        mongo: { status: mongoPing.status === "fulfilled" ? "up" : "down" },
        redis: { status: redisPing.status === "fulfilled" ? "up" : "down" },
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
