/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

// Cloudflare doesn't honor `stale-while-revalidate` with `s-maxage`.
const BROWSER_CACHE_CONTROL = "public, max-age=0, must-revalidate";

export function cacheHeaders(edge: string): Record<string, string> {
  return {
    "Cache-Control": BROWSER_CACHE_CONTROL,
    "CDN-Cache-Control": edge,
  };
}

export const NOT_FOUND_EDGE = "max-age=300";

export const NO_STORE = { "Cache-Control": "no-store" };

// For a response whose route would otherwise set an edge TTL.
export const NO_STORE_EDGE = {
  "Cache-Control": "no-store",
  "CDN-Cache-Control": "no-store",
};

export const RETRY_AFTER_SECONDS = 30;

export const IMMUTABLE_HEADERS = {
  "Cache-Control": "public, max-age=31536000, immutable",
  "CDN-Cache-Control": "max-age=31536000",
};
