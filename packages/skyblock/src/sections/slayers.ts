/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { LEVELING } from "#data";
import { add } from "@statsify/math";
import { getLevel, toLevelCosts } from "#leveling";
import { type Level, SLAYER_BOSSES, type SlayerBoss, toRecord } from "#types";
import type { APIData } from "@statsify/util";

export interface SlayersSection {
  xp: number;
  // kills[0] counts tier 1.
  bosses: Record<SlayerBoss, { level: Level; kills: number[]; magicFind: number }>;
}

const SLAYER_COSTS = toRecord(SLAYER_BOSSES, (boss) => toLevelCosts(LEVELING.slayerXp[boss]));

const MAX_LEVEL_EXTRA_MAGIC_FIND = 1;

const getSlayerMagicFind = ({ level, maxLevel }: Pick<Level, "level" | "maxLevel">) =>
  level === maxLevel ? level + MAX_LEVEL_EXTRA_MAGIC_FIND : level;

export function getSlayerLevel(member: APIData, boss: SlayerBoss): Level {
  const costs = SLAYER_COSTS[boss];
  return getLevel(member.slayer?.slayer_bosses?.[boss]?.xp ?? 0, costs, costs.length);
}

export function getSlayers(member: APIData): SlayersSection {
  const bosses = toRecord(SLAYER_BOSSES, (boss) => {
    const raw = member.slayer?.slayer_bosses?.[boss];
    const kills = Array.from(
      { length: LEVELING.slayerToHighestTier[boss] },
      (_, i) => raw?.[`boss_kills_tier_${i}`] ?? 0
    );

    const level = getSlayerLevel(member, boss);

    return { level, kills, magicFind: getSlayerMagicFind(level) };
  });

  return {
    xp: add(...Object.values(bosses).map(({ level }) => level.xp)),
    bosses,
  };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getSlayerMagicFind", () => {
    it("should add 1 per level and 1 more at the max level", () => {
      expect(getSlayerMagicFind({ level: 0, maxLevel: 9 })).toBe(0);
      expect(getSlayerMagicFind({ level: 8, maxLevel: 9 })).toBe(8);
      expect(getSlayerMagicFind({ level: 9, maxLevel: 9 })).toBe(10);
      expect(getSlayerMagicFind({ level: 5, maxLevel: 5 })).toBe(6);
    });
  });
}
