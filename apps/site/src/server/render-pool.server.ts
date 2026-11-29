/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { RenderPool } from "@statsify/profiles/pool";
import { createRequire } from "node:module";
import { onShutdown, shuttingDown } from "./shutdown.server";
import { siteConfig } from "./config.server";

export const RENDER_QUEUE_LIMIT = 48;
export const RENDER_TIMEOUT_MS = 14_000;

const POOL = Symbol.for("statsify.site.renderPool");

// The startup plugin and the app are bundled apart, so the pool is global.
export function renderPool(): Promise<RenderPool> {
  if (shuttingDown())
    return Promise.reject(new Error("The site is shutting down"));

  const global = globalThis as typeof globalThis & {
    [POOL]?: Promise<RenderPool>;
  };

  global[POOL] ??= siteConfig().then(({ renderWorkers }) => {
    const pool = new RenderPool({
      // Nitro bundles this file away from the package's own `worker.js`.
      worker: createRequire(import.meta.url).resolve(
        "@statsify/profiles/worker",
      ),
      size: renderWorkers,
      queueLimit: RENDER_QUEUE_LIMIT,
      timeoutMs: RENDER_TIMEOUT_MS,
    });
    onShutdown(() => pool.close());
    return pool;
  });

  return global[POOL];
}
