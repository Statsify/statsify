/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { mkdir, readdir, rename, unlink, writeFile } from "node:fs/promises";
import { Textures } from "@statsify/textures";
import { createHash } from "node:crypto";
import { parseArgs } from "node:util";
import { resolve } from "node:path";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { scales: { type: "string", default: "2,3" } },
});

const [name, ...packs] = positionals;
if (!name || packs.length === 0)
  throw new Error("Give the atlas a name and its packs, lowest priority first");

const scales = values.scales.split(",").map(Number);
if (!scales.every((scale) => Number.isInteger(scale) && scale > 0))
  throw new Error(`--scales takes whole numbers from 1 up, not ${values.scales}`);

const OUT = new URL("../atlas/", import.meta.url);
const HASH = /^[\da-f]{16}\.png$/;

const start = performance.now();

const callerFolder = process.env.INIT_CWD ?? "";
const textures = await Textures.load(packs.map((pack) => resolve(callerFolder, pack)));
const { png, json, skipped } = await textures.atlas(scales);

const hash = createHash("sha256").update(png).digest("hex").slice(0, 16);
const image = `${name}.${hash}.png`;
const data = { image, hash, ...JSON.parse(json) };

await mkdir(OUT, { recursive: true });
await writeFile(new URL(image, OUT), png);

const map = new URL(`${name}.json`, OUT);
const partialMap = new URL(`${name}.json.tmp`, OUT);
await writeFile(partialMap, `${JSON.stringify(data)}\n`);
await rename(partialMap, map);

const stale = (await readdir(OUT)).filter(
  (file) => file.startsWith(`${name}.`) && HASH.test(file.slice(name.length + 1)) && file !== image
);
await Promise.all(stale.map((file) => unlink(new URL(file, OUT))));

const seconds = ((performance.now() - start) / 1000).toFixed(1);
console.log(
  `${image}: ${png.readUInt32BE(16)} × ${png.readUInt32BE(20)}, ${png.length} bytes, ` +
    `${Object.keys(data.icons).length} icons, ${Object.keys(data.layers).length} drawn from ` +
    `layers, ${Object.keys(data.textures).length} textures, ${seconds}s`
);
if (skipped.length > 0) console.log(`Skipped ${skipped.length}:\n${skipped.join("\n")}`);
