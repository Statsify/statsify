/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ROOT } from "./utils.ts";
import { join } from "node:path";
import { writeFileSync } from "node:fs";

interface QuestObjective {
  id: string;
  type: string;
  integer?: number;
}

interface Quest {
  id: string;
  objectives: QuestObjective[];
}

const response = await fetch("https://api.hypixel.net/v2/resources/quests", {
  signal: AbortSignal.timeout(30_000),
});
if (!response.ok) throw new Error(`Failed to fetch quests: ${response.status}`);

const { quests } = (await response.json()) as {
  quests: Record<string, Quest[]>;
};

const targets = Object.values(quests)
  .flat()
  .filter(({ objectives }) => objectives.length === 1 && objectives[0].type === "IntegerObjective")
  .map(
    ({ id, objectives: [objective] }) =>
      [id, { objective: objective.id, target: objective.integer }] as const
  )
  .sort(([a], [b]) => a.localeCompare(b));

writeFileSync(
  join(ROOT, "packages/schemas/src/player/gamemodes/quests/objective-targets.json"),
  `${JSON.stringify(Object.fromEntries(targets), null, 2)}\n`
);

console.log(`Wrote ${targets.length} quest targets`);
