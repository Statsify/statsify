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

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("parseQuestTargets", () => {
    it("should keep quests with one integer objective", () => {
      const resource = {
        success: true,
        quests: {
          arcade: [
            {
              id: "arcade_gamer",
              objectives: [{ id: "play", type: "IntegerObjective", integer: 3 }],
            },
          ],
          quake: [
            {
              id: "quake_daily_play",
              objectives: [{ id: "quake_daily_play", type: "IntegerObjective", integer: 3 }],
            },
            {
              id: "quake_weekly_play",
              objectives: [
                { id: "quake_weekly_play", type: "IntegerObjective", integer: 20 },
                { id: "quake_weekly_streak", type: "IntegerObjective", integer: 10 },
              ],
            },
          ],
          hungergames: [
            {
              id: "blitz_win",
              objectives: [{ id: "winblitz", type: "BooleanObjective" }],
            },
          ],
        },
      };

      expect(parseQuestTargets(resource)).toEqual({
        arcade_gamer: { objective: "play", target: 3 },
        quake_daily_play: { objective: "quake_daily_play", target: 3 },
      });
    });

    it("should return undefined when there are no quest targets", () => {
      expect(parseQuestTargets(undefined)).toBeUndefined();
      expect(parseQuestTargets({ success: false, cause: "Internal error" })).toBeUndefined();
      expect(parseQuestTargets({ success: true, quests: {} })).toBeUndefined();
      expect(
        parseQuestTargets({ success: true, quests: { arcade: [{ id: "arcade_gamer" }] } })
      ).toBeUndefined();
    });
  });
}
