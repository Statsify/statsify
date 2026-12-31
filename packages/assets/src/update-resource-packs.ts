/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";
import { PINS_URL, type PinnedPack, downloadBytes, hash, readPins } from "./resource-packs.ts";
import { unzipSync } from "fflate";
import { writeFile } from "node:fs/promises";

const HYPIXEL_PACKS_URL = "https://api.hypixel.net/v2/resources/packs";

function licenseHash(zip: Uint8Array, source: string) {
  const license = unzipSync(zip, { filter: ({ name }) => name === "LICENSE" }).LICENSE;
  if (!license) throw new Error(`${source} has no LICENSE`);
  return hash("sha256", license);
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

  const zip = await downloadBytes(version.url);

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
  };
}

const [pins, body] = await Promise.all([readPins(), downloadBytes(HYPIXEL_PACKS_URL)]);
const listing: APIData = JSON.parse(new TextDecoder().decode(body));

const repinned = await Promise.all(
  Object.entries(pins).map(async ([id, pinned]) => [id, await repin(listing, id, pinned)])
);
await writeFile(PINS_URL, `${JSON.stringify(Object.fromEntries(repinned), null, 2)}\n`);
