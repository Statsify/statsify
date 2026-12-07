/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type AnyContractProcedure,
  type AnyContractRouter,
  ProcedureContract,
} from "@orpc/contract";
import { API_TIMEOUT_MS, apiUrl, rpcHeaders } from "./rpc.server";
import { getEdgeMeta, site } from "@statsify/contract/site";
import { cacheHeaders } from "~/lib/cache";
import { getOpenAPIMeta } from "@orpc/openapi";
import { z } from "zod";

const procedures = (router: AnyContractRouter): AnyContractProcedure[] =>
  router instanceof ProcedureContract ? [router] : Object.values(router).flatMap(procedures);

function inputKeys(schema: unknown): string[] {
  if (schema instanceof z.ZodObject) return Object.keys(schema.shape);
  if (schema instanceof z.ZodUnion) return [...new Set(schema.options.flatMap(inputKeys))];
  return [];
}

const RPC_PROCEDURES = new Map<string, { ttl: number; params: string[]; upstream: string }>();

for (const procedure of procedures(site)) {
  const route = getOpenAPIMeta(procedure);
  const ttl = getEdgeMeta(procedure);
  if (route?.method !== "GET" || !route.path || ttl === undefined) continue;
  RPC_PROCEDURES.set(route.path.slice(1), {
    ttl,
    params: (procedure["~orpc"].inputSchemas ?? []).flatMap(inputKeys),
    upstream: `${route.prefix ?? ""}${route.path}`,
  });
}

const RETRY_AFTER_SECONDS = 30;

const json = (
  status: number,
  body: Record<string, unknown>,
  headers: Record<string, string> = {}
) =>
  Response.json(
    { status, ...body },
    { status, headers: { "Cache-Control": "no-store", ...headers } }
  );

// Extra parameters could bypass the edge cache for the same API request.
function upstreamSearch(search: string, params: string[]): string | null {
  const incoming = new URLSearchParams(search);
  const outgoing = new URLSearchParams();

  for (const [key, value] of incoming) {
    const name = key.replace(/\[\d+\]$/, "");
    if (!params.includes(name)) return null;
    outgoing.append(key, value);
  }

  outgoing.sort();
  const query = outgoing.toString();
  return query ? `?${query}` : "";
}

export async function proxyRpc(procedure: string, search: string): Promise<Response> {
  const entry = RPC_PROCEDURES.get(procedure);
  if (!entry) return json(404, { code: "NOT_FOUND", message: "Unknown procedure" });

  const query = upstreamSearch(search, entry.params);
  if (query === null)
    return json(400, {
      code: "BAD_REQUEST",
      message: "Unknown query parameter",
    });

  const upstream = await fetch(`${await apiUrl()}${entry.upstream}${query}`, {
    headers: await rpcHeaders(),
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  }).catch(() => null);

  if (!upstream || upstream.status === 429 || upstream.status >= 500) {
    await upstream?.body?.cancel();
    return json(
      503,
      {
        code: "SERVICE_UNAVAILABLE",
        message: "Statsify is busy, try again shortly",
      },
      { "Retry-After": String(RETRY_AFTER_SECONDS) }
    );
  }

  const headers = new Headers(
    upstream.status === 200 ? cacheHeaders(`max-age=${entry.ttl}`) : { "Cache-Control": "no-store" }
  );
  headers.set("content-type", upstream.headers.get("content-type") ?? "application/json");

  return new Response(upstream.body, { status: upstream.status, headers });
}

if (import.meta.vitest) {
  const { describe, expect, it } = import.meta.vitest;

  describe("upstreamSearch", () => {
    it("keeps only the procedure's parameters, in a fixed order, and refuses anything else", () => {
      expect(upstreamSearch("?page=2&field=wins", ["field", "page"])).toBe("?field=wins&page=2");
      expect(upstreamSearch("?names[1]=b&names[0]=a", ["names"])).toBe(
        "?names%5B0%5D=a&names%5B1%5D=b"
      );
      expect(upstreamSearch("?field=wins&cb=1", ["field", "page"])).toBeNull();
      expect(upstreamSearch("", ["field"])).toBe("");
    });
  });

  describe("RPC_PROCEDURES", () => {
    it("opens the contract's GET procedures that have an edge TTL, with their input's parameters", () => {
      expect(RPC_PROCEDURES.get("player/resolve")).toEqual({
        ttl: 60,
        params: ["name", "uuid"],
        upstream: "/site/player/resolve",
      });
      expect(RPC_PROCEDURES.get("leaderboard/page")).toEqual({
        ttl: 60,
        params: ["field", "page", "size", "around"],
        upstream: "/site/leaderboard/page",
      });
      expect(RPC_PROCEDURES.get("leaderboard/list")).toEqual({
        ttl: 3600,
        params: [],
        upstream: "/site/leaderboard/list",
      });
      expect(RPC_PROCEDURES.has("player/full")).toBe(false);
      expect(RPC_PROCEDURES.has("player/refresh")).toBe(false);
    });
  });
}
