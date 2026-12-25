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
  quests.sort((a, b) => a.id.localeCompare(b.id));

  const targets: Record<string, QuestTarget> = {};

  for (const { id, objectives } of quests) {
    if (objectives?.length !== 1) continue;

    const [objective] = objectives;

    if (objective.type !== "IntegerObjective") continue;

    targets[id] = { objective: objective.id, target: objective.integer };
  }

  return Object.keys(targets).length > 0 ? targets : undefined;
}
