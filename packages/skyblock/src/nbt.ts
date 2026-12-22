/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import nbt from "prismarine-nbt";
import { gunzipSync } from "node:zlib";
import type { APIData } from "@statsify/util";

export function decodeInventory(data: string | APIData): (APIData | null)[] {
  const buffer = Buffer.from(typeof data === "string" ? data : data.data, "base64");

  const parsed = nbt.parseUncompressed(gunzipSync(buffer), "big");
  const { i } = nbt.simplify(parsed);

  // An empty slot simplifies to {}.
  return i.map((slot: APIData) => ("id" in slot ? slot : null));
}
