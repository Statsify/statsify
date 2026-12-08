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

export function getSlayers(member: APIData): SlayersSection {
  const bosses = SLAYER_BOSSES.map((boss) => {
    const thresholds = LEVELING.slayer_xp[boss];
    const raw = member.slayer?.slayer_bosses?.[boss];
    const xp = raw?.xp ?? 0;
    const kills = Array.from(
      { length: LEVELING.slayer_to_highest_tier[boss] },
      (_, i) => raw?.[`boss_kills_tier_${i}`] ?? 0
    );
    return [
      boss,
      {
        level: getLevel(xp, toLevelCosts(thresholds), thresholds.length),
        kills,
      },
    ] as const;
  });

  return {
    xp: add(...bosses.map(([, { level }]) => level.xp)),
    bosses: Object.fromEntries(bosses) as SlayersSection["bosses"],
  };
}
