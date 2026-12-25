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
  bosses: Record<SlayerBoss, { level: Level; kills: number[] }>;
}

const SLAYER_COSTS = toRecord(SLAYER_BOSSES, (boss) => toLevelCosts(LEVELING.slayer_xp[boss]));

export function getSlayerLevel(member: APIData, boss: SlayerBoss): Level {
  const costs = SLAYER_COSTS[boss];
  return getLevel(member.slayer?.slayer_bosses?.[boss]?.xp ?? 0, costs, costs.length);
}

export function getSlayers(member: APIData): SlayersSection {
  const bosses = toRecord(SLAYER_BOSSES, (boss) => {
    const raw = member.slayer?.slayer_bosses?.[boss];
    const kills = Array.from(
      { length: LEVELING.slayer_to_highest_tier[boss] },
      (_, i) => raw?.[`boss_kills_tier_${i}`] ?? 0
    );

    return { level: getSlayerLevel(member, boss), kills };
  });

  return {
    xp: add(...Object.values(bosses).map(({ level }) => level.xp)),
    bosses,
  };
}
