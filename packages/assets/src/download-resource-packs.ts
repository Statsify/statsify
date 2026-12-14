/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type PinnedPack, get, hash, readPins } from "./resource-packs.ts";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { getAssetPath } from "./paths.ts";
import { join } from "node:path";

const OUT = getAssetPath("resource-packs", "public");

async function download(id: string, pack: PinnedPack) {
  const path = join(OUT, `${id.toLowerCase()}.zip`);

  if (existsSync(path) && hash("sha1", await readFile(path)) === pack.sha1) {
    console.log(`${path} is already ${id} ${pack.deployId}`);
    return;
  }

  const zip = await get(pack.url);
  if (hash("sha1", zip) !== pack.sha1)
    throw new Error(`${pack.url} doesn't match the pinned sha1, ${pack.sha1}`);

  await mkdir(OUT, { recursive: true });
  await writeFile(path, zip);
  console.log(`Downloaded ${id} ${pack.deployId} to ${path}`);
}

const pins = await readPins();
await Promise.all(Object.entries(pins).map(([id, pack]) => download(id, pack)));
