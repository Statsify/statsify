/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { LEVELING } from "#data";
import { add } from "@statsify/math";
import { fractionalLevel, getLevel } from "#leveling";
import type { Level } from "#types";
import type { APIData } from "@statsify/util";

export const DUNGEON_CLASSES = ["healer", "mage", "berserk", "archer", "tank"] as const;

type DungeonClass = (typeof DUNGEON_CLASSES)[number];

interface DungeonFloor {
  floor: number;
  played: number;
  completions: number;
  bestScore?: number;
  fastest?: number;
  fastestS?: number;
  fastestSPlus?: number;
}

export interface DungeonsSection {
  catacombs: Level;
  classes: Record<DungeonClass, Level>;
  classAverage: number;
  selectedClass?: string;
  secrets: number;
  floors: Record<"normal" | "master", DungeonFloor[]>;
  highestFloor: Partial<Record<"normal" | "master", number>>;
}

const MAX_LEVEL = LEVELING.leveling_caps.catacombs;
const FLOOR_COUNT = 8;

const getDungeonLevel = (xp = 0) => getLevel(xp, LEVELING.catacombs, MAX_LEVEL, { overflow: true });

function getFloors(type: APIData | undefined, first: number): DungeonFloor[] {
  return Array.from({ length: FLOOR_COUNT - first }, (_, i) => {
    const key = String(first + i);
    const completions = type?.tier_completions?.[key] ?? 0;
    return {
      floor: first + i,
      // Master Mode often has no times_played, though each clear was a run.
      played: Math.max(type?.times_played?.[key] ?? 0, completions),
      completions,
      bestScore: type?.best_score?.[key],
      fastest: type?.fastest_time?.[key],
      fastestS: type?.fastest_time_s?.[key],
      fastestSPlus: type?.fastest_time_s_plus?.[key],
    };
  });
}

export function getDungeons(member: APIData): DungeonsSection {
  const dungeons = member.dungeons;
  const types = dungeons?.dungeon_types;

  const classes = Object.fromEntries(
    DUNGEON_CLASSES.map((name) => [
      name,
      getDungeonLevel(dungeons?.player_classes?.[name]?.experience),
    ])
  ) as DungeonsSection["classes"];

  return {
    catacombs: getDungeonLevel(types?.catacombs?.experience),
    classes,
    classAverage: add(...Object.values(classes).map(fractionalLevel)) / DUNGEON_CLASSES.length,
    selectedClass: dungeons?.selected_dungeon_class,
    secrets: dungeons?.secrets ?? 0,
    floors: {
      normal: getFloors(types?.catacombs, 0),
      master: getFloors(types?.master_catacombs, 1),
    },
    highestFloor: {
      normal: types?.catacombs?.highest_tier_completed,
      master: types?.master_catacombs?.highest_tier_completed,
    },
  };
}
