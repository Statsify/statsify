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
import type { Level } from "#types";
import type { APIData } from "@statsify/util";

export const SLAYER_BOSSES = ["zombie", "spider", "wolf", "enderman", "blaze", "vampire"] as const;

export type SlayerBoss = (typeof SLAYER_BOSSES)[number];

export interface SlayersSection {
  xp: number;
  // kills[0] counts tier 1.
  bosses: Record<SlayerBoss, { level: Level; kills: number[] }>;
}

const SLAYER_COSTS = Object.fromEntries(
  SLAYER_BOSSES.map((boss) => [boss, toLevelCosts(LEVELING.slayer_xp[boss])])
) as Record<SlayerBoss, number[]>;

export function getSlayerLevel(member: APIData, boss: SlayerBoss): Level {
  const costs = SLAYER_COSTS[boss];
  return getLevel(member.slayer?.slayer_bosses?.[boss]?.xp ?? 0, costs, costs.length);
}

export function getSlayers(member: APIData): SlayersSection {
  const bosses = SLAYER_BOSSES.map((boss) => {
    const raw = member.slayer?.slayer_bosses?.[boss];
    const kills = Array.from(
      { length: LEVELING.slayer_to_highest_tier[boss] },
      (_, i) => raw?.[`boss_kills_tier_${i}`] ?? 0
    );
    return [boss, { level: getSlayerLevel(member, boss), kills }] as const;
  });

  return {
    xp: add(...bosses.map(([, { level }]) => level.xp)),
    bosses: Object.fromEntries(bosses) as SlayersSection["bosses"],
  };
}
