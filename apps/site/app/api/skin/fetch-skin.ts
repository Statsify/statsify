/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { after } from "next/server";
import { env } from "~/app/env";

const SKIN_CACHE_CONTROL = "public, max-age=86400";

export async function fetchSkin(request: Request, path: string) {
  // `next dev` runs on Node, which has no Cache API, so skins there skip the cache.
  const cache = typeof caches === "undefined" ? undefined : await caches.open("skins");
  // Keying by `request` throws: Next passes a Proxy of it, which the Workers Cache API rejects.
  const key = request.url;
  const cached = await cache?.match(key);
  if (cached) return cached;

  const skin = await fetch(`${env.API_URL}${path}`, { headers: { "X-API-KEY": env.API_KEY } });
  if (!skin.ok) return skin;

  const response = new Response(skin.body, skin);
  response.headers.set("Cache-Control", SKIN_CACHE_CONTROL);

  if (cache) {
    const copy = response.clone();
    after(() => cache.put(key, copy));
  }

  return response;
}
