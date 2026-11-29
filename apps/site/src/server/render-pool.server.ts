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

// About a second of backlog at the cold render rate, counting misses still loading.
export const RENDER_QUEUE_LIMIT = 48;

const POOL = Symbol.for("statsify.site.renderPool");

// The startup plugin and the app are bundled apart, so they share the pool on globalThis.
export function renderPool(): Promise<RenderPool> {
  if (shuttingDown()) return Promise.reject(new Error("The site is shutting down"));

  const global = globalThis as typeof globalThis & { [POOL]?: Promise<RenderPool> };

  global[POOL] ??= siteConfig().then(({ renderWorkers }) => {
    const pool = new RenderPool({
      // Nitro bundles this file away from the package's own `worker.js`.
      worker: createRequire(import.meta.url).resolve("@statsify/profiles/worker"),
      size: renderWorkers,
      queueLimit: RENDER_QUEUE_LIMIT,
    });
    onShutdown(() => pool.close());
    return pool;
  });

  return global[POOL];
}
