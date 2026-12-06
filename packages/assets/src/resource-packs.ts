/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { getAssetPath } from "./paths.ts";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { readZipFile } from "@statsify/textures";

interface PinnedPack {
  deployId: string;
  packFormat: number;
  url: string;
  sha1: string;
  size: number;
  licenseSha256: string;
}

const PINS = new URL("../resource-packs.json", import.meta.url);
const OUT = getAssetPath("resource-packs", "public");

const HYPIXEL_PACKS = "https://api.hypixel.net/v2/resources/packs";
const DOWNLOAD_TIMEOUT = 120_000;

const hash = (algorithm: "sha1" | "sha256", data: Uint8Array) =>
  createHash(algorithm).update(data).digest("hex");

async function get(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT) });
  if (!response.ok) throw new Error(`${url}: ${response.status} ${response.statusText}`);
  return new Uint8Array(await response.arrayBuffer());
}

function licenseHash(zip: Uint8Array, source: string) {
  const license = readZipFile(zip, "LICENSE");
  if (!license) throw new Error(`${source} has no LICENSE`);
  return hash("sha256", license);
}

function verify(zip: Uint8Array, pack: PinnedPack, source: string) {
  if (zip.length !== pack.size)
    throw new Error(`${source} is ${zip.length} bytes, not the pinned ${pack.size}`);
  if (hash("sha1", zip) !== pack.sha1)
    throw new Error(`${source} doesn't match the pinned sha1, ${pack.sha1}`);
  if (licenseHash(zip, source) !== pack.licenseSha256)
    throw new Error(`${source}'s LICENSE isn't the reviewed one, sha256 ${pack.licenseSha256}`);
}

async function download(id: string, pack: PinnedPack) {
  const path = join(OUT, `${id.toLowerCase()}.zip`);

  if (existsSync(path)) {
    const zip = await readFile(path);

    if (hash("sha1", zip) === pack.sha1) {
      verify(zip, pack, path);
      console.log(`${path} is already ${id} ${pack.deployId}`);
      return;
    }
  }

  const zip = await get(pack.url);
  verify(zip, pack, pack.url);

  await mkdir(OUT, { recursive: true });
  await writeFile(path, zip);
  console.log(`Downloaded ${id} ${pack.deployId} to ${path}`);
}

async function repin(listing: APIData, id: string, pinned: PinnedPack): Promise<PinnedPack> {
  const pack = listing.packs?.find((pack: APIData) => pack.id === id);
  const version = pack?.versions?.find(
    (version: APIData) => version.packFormat === pinned.packFormat
  );

  if (!pack?.deployId || !version?.url || !version.hash)
    throw new Error(`Hypixel lists no ${id} pack in format ${pinned.packFormat}`);

  if (version.hash === pinned.sha1) {
    console.log(`${id} ${pinned.deployId} is still the latest`);
    return pinned;
  }

  const zip = await get(version.url);
  if (hash("sha1", zip) !== version.hash)
    throw new Error(`${version.url} doesn't match the sha1 it's listed with, ${version.hash}`);

  const license = licenseHash(zip, version.url);

  if (license !== pinned.licenseSha256) {
    console.error(
      `${id} ${pack.deployId} has a new LICENSE (sha256 ${license}), so ${pinned.deployId} ` +
        `stays pinned. Once it's reviewed, put that sha256 in licenseSha256 and run this again.`
    );
    process.exitCode = 1;
    return pinned;
  }

  console.log(`Pinned ${id} ${pack.deployId} in place of ${pinned.deployId}`);
  return {
    ...pinned,
    deployId: pack.deployId,
    url: version.url,
    sha1: version.hash,
    size: zip.length,
  };
}

const { values } = parseArgs({ options: { update: { type: "boolean" } } });
const pins: Record<string, PinnedPack> = JSON.parse(await readFile(PINS, "utf8"));

if (values.update) {
  const listing: APIData = JSON.parse(new TextDecoder().decode(await get(HYPIXEL_PACKS)));
  const repinned = await Promise.all(
    Object.entries(pins).map(async ([id, pinned]) => [id, await repin(listing, id, pinned)])
  );
  await writeFile(PINS, `${JSON.stringify(Object.fromEntries(repinned), null, 2)}\n`);
} else {
  await Promise.all(Object.entries(pins).map(([id, pack]) => download(id, pack)));
}
