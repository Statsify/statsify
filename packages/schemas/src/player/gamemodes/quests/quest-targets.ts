/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";

export interface QuestTarget {
  objective: string;
  target: number;
}

export function parseQuestTargets(resource?: APIData): Record<string, QuestTarget> | undefined {
  const quests = Object.values<APIData[]>(resource?.quests ?? {}).flat();

  const targets = quests
    .filter(
      ({ objectives }) => objectives?.length === 1 && objectives[0].type === "IntegerObjective"
    )
    .map(
      ({ id, objectives: [objective] }) =>
        [id, { objective: objective.id, target: objective.integer }] as const
    )
    .sort(([a], [b]) => a.localeCompare(b));

  return targets.length > 0 ? Object.fromEntries(targets) : undefined;
}
