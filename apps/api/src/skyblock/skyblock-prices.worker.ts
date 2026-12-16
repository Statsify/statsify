/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { gzipSync } from "node:zlib";
import { parentPort } from "node:worker_threads";
import { type Bazaar, type ItemsResource, buildPriceMap } from "@statsify/skyblock";
import type { APIData } from "@statsify/util";

export interface RebuildRequest {
  timeout: number;
  bazaar: Bazaar;
  items: ItemsResource;
}

export type RebuildResult = { data: Uint8Array; asOf: number } | { error: unknown };

const AUCTIONS_URL = "https://api.hypixel.net/v2/skyblock/auctions";
const PAGES_IN_FLIGHT = 4;

async function getPage(page: number, timeout: number): Promise<APIData> {
  const response = await fetch(`${AUCTIONS_URL}?page=${page}`, {
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) {
    throw new Error(`auctions page ${page} answered ${response.status}`);
  }

  return response.json();
}

async function* getPages(timeout: number): AsyncGenerator<APIData> {
  const first = await getPage(0, timeout);
  if (!Number.isInteger(first.totalPages)) {
    throw new TypeError(`auctions page 0 has no totalPages (${first.totalPages})`);
  }

  yield first;

  for (let start = 1; start < first.totalPages; start += PAGES_IN_FLIGHT) {
    const count = Math.min(PAGES_IN_FLIGHT, first.totalPages - start);
    const pages = Array.from({ length: count }, (_, i) => getPage(start + i, timeout));
    // oxlint-disable-next-line no-await-in-loop -- decode a batch before the next
    yield* await Promise.all(pages);
  }
}

parentPort?.on("message", async ({ timeout, bazaar, items }: RebuildRequest) => {
  try {
    const map = await buildPriceMap(getPages(timeout), bazaar, items);
    const data = gzipSync(JSON.stringify(map));
    const result: RebuildResult = { data, asOf: map.asOf };
    parentPort?.postMessage(result);
  } catch (error) {
    const result: RebuildResult = { error };
    parentPort?.postMessage(result);
  }
});
