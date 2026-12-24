/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Agent, fetch, type RequestInit } from "undici";
import { OpenAPILink } from "@orpc/openapi/fetch";
import { contract } from "@statsify/contract";
import { createORPCClient, createSafeClient } from "@orpc/client";
import type { RouterContractClient } from "@orpc/contract";

const keepAliveAgent = new Agent({ keepAliveTimeout: 30_000 });

const link = new OpenAPILink(contract, {
  origin: "http://localhost:3000",
  url: "/",
  headers: () => ({
    "x-api-key": "test",
  }),
  interceptors: [
    async ({ next, path }) => {
      const parts = path.join(".");
      console.time(parts);

      try {
        return await next();
      } finally {
        console.timeEnd(parts);
      }
    },
  ],
  plugins: [],
  fetch: (url, init) => {
    return fetch(url, {
      dispatcher: keepAliveAgent,
      signal: AbortSignal.timeout(10_000),
      ...(init as RequestInit),
    }) as unknown as Promise<Response>;
  },
});

const baseClient: RouterContractClient<typeof contract> = createORPCClient(link);
export const client = createSafeClient(baseClient);
