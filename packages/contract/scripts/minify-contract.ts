/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { join } from "node:path";
import { minifyContractRouter } from "@orpc/contract";
import { mkdirSync, writeFileSync } from "node:fs";
import { site } from "../src/site/index.ts";

// The browser link only needs routes and error codes.
const dist = join(import.meta.dirname, "..", "dist");
mkdirSync(dist, { recursive: true });
// The browser calls the site's proxy, which adds the API's /site prefix
const withoutPrefix = (key: string, value: unknown) => (key === "prefix" ? undefined : value);
writeFileSync(
  join(dist, "site.min.json"),
  JSON.stringify(minifyContractRouter(site), withoutPrefix)
);
