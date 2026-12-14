/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";
import { join } from "node:path";
import { parseQuestTargets } from "./quest-targets.ts";
import { writeFile } from "node:fs/promises";

const QUESTS_URL = "https://api.hypixel.net/v2/resources/quests";
const QUESTS_TIMEOUT = 30_000;

const resource: APIData | undefined = await fetch(QUESTS_URL, {
  signal: AbortSignal.timeout(QUESTS_TIMEOUT),
})
  .then((response) => (response.ok ? response.json() : undefined))
  .catch(() => undefined);

const targets = parseQuestTargets(resource);

if (targets) {
  await writeFile(
    join(import.meta.dirname, "objective-targets.json"),
    `${JSON.stringify(targets, null, 2)}\n`
  );

  console.log(`Wrote ${Object.keys(targets).length} quest targets`);
} else {
  console.warn("Kept the committed quest targets");
}
