/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { OpenAPILink } from "@orpc/openapi/fetch";
import { type SiteClient, decodeErrorResponse, site } from "@statsify/contract/site";
import { createORPCClient } from "@orpc/client";
import { siteConfig } from "./config.server";

export const API_TIMEOUT_MS = 10_000;

export async function apiUrl() {
  const { apiRoute } = await siteConfig();
  return apiRoute.replace(/\/$/, "");
}

export async function rpcHeaders() {
  const { apiKey } = await siteConfig();
  return { "x-api-key": apiKey };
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
