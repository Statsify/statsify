/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { NO_STORE, RETRY_AFTER_SECONDS } from "~/lib/cache";
import { OpenAPILink } from "@orpc/openapi/fetch";
import { type SiteClient, decodeErrorResponse, site } from "@statsify/contract/site";
import { createORPCClient } from "@orpc/client";
import { siteConfig } from "./config.server";

const API_TIMEOUT_MS = 10_000;

export async function apiUrl() {
  const { apiRoute } = await siteConfig();
  return apiRoute.replace(/\/$/, "");
}

async function rpcHeaders() {
  const { apiKey } = await siteConfig();
  return { "x-api-key": apiKey };
}

/**
 * A GET to the API with the site's key, for the proxies. `null` when the API
 * refused (429), failed (5xx) or didn't
 * answer, which they pass on as `unavailable()`.
 */
export async function fetchApi(url: string | URL): Promise<Response | null> {
  const upstream = await fetch(url, {
    headers: await rpcHeaders(),
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  }).catch(() => null);
  if (upstream && upstream.status !== 429 && upstream.status < 500) return upstream;
  await upstream?.body?.cancel();
  return null;
}

export function unavailable(body?: Record<string, unknown>): Response {
  const init = {
    status: 503,
    headers: { ...NO_STORE, "Retry-After": String(RETRY_AFTER_SECONDS) },
  };
  return body ? Response.json(body, init) : new Response(null, init);
}

export const rpcServerClient: SiteClient = createORPCClient(
  new OpenAPILink(site, {
    origin: apiUrl,
    headers: rpcHeaders,
    errorResponseBodyDecoder: decodeErrorResponse,
    fetch: (url, init) => {
      const timeout = AbortSignal.timeout(API_TIMEOUT_MS);
      return fetch(url, {
        ...init,
        signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
      });
    },
  })
);
