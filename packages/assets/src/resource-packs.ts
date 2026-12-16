/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export interface PinnedPack {
  deployId: string;
  packFormat: number;
  url: string;
  sha1: string;
  licenseSha256: string;
}

export const PINS_URL = new URL("../resource-packs.json", import.meta.url);

const DOWNLOAD_TIMEOUT = 120_000;

export const readPins = async (): Promise<Record<string, PinnedPack>> =>
  JSON.parse(await readFile(PINS_URL, "utf8"));

export const hash = (algorithm: "sha1" | "sha256", data: Uint8Array) =>
  createHash(algorithm).update(data).digest("hex");

export async function downloadBytes(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT) });
  if (!response.ok) throw new Error(`${url}: ${response.status} ${response.statusText}`);
  return new Uint8Array(await response.arrayBuffer());
}
