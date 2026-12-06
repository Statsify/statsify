/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { existsSync } from "node:fs";
import { join } from "node:path";

type AssetSource = "public" | "private";

const ASSETS_PATH = "../../assets";
const PRIVATE_ASSETS_PATH = join(ASSETS_PATH, "private");

export const HAS_PRIVATE_ASSETS = existsSync(join(PRIVATE_ASSETS_PATH, "LICENSE"));

const inferAssetSource = (file: string): AssetSource =>
  HAS_PRIVATE_ASSETS && existsSync(join(PRIVATE_ASSETS_PATH, file)) ? "private" : "public";

export const getAssetPath = (path: string, source?: AssetSource) => {
  source ??= inferAssetSource(path);
  return join(ASSETS_PATH, source, path);
};

export const getResourcePackPath = (id: string) =>
  getAssetPath(`resource-packs/${id.toLowerCase()}.zip`, "public");
