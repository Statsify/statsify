/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { BESTIARY, type BestiaryFamily } from "#data";
import { add } from "@statsify/math";
import { countTiersReached } from "#leveling";
import type { APIData } from "@statsify/util";

export interface BestiarySection {
  milestone: number;
  tiers: number;
  maxTiers: number;
  maxed: number;
  total: number;
  pages: { category?: string; name: string; families: BestiaryFamilyView[] }[];
}

interface BestiaryFamilyView {
  kills: number;
  tier: number;
  maxTier: number;
}

function getBestiaryTier(kills: number, cap: number, bracket: number[]) {
  const thresholds = bracket.filter((needed) => needed <= cap);
  return { tier: countTiersReached(kills, thresholds), maxTier: thresholds.length };
}

const MOB_LEVEL = /_\d+$/;

// Stranded's kill ids are "island_<mob>_<level>", at levels the families don't list.
const STRANDED_FAMILY_IDS = new Map<string, string>();

for (const id of BESTIARY.pages.flatMap(({ families }) => families.flatMap(({ ids }) => ids))) {
  const mob = `island_${id.replace(MOB_LEVEL, "")}`;
  // Only one of two families that share a mob may count its kills.
  if (!STRANDED_FAMILY_IDS.has(mob)) STRANDED_FAMILY_IDS.set(mob, id);
}

function countKills(kills: Record<string, number>) {
  const counts = new Map<string, number>();

  for (const [id, count] of Object.entries(kills)) {
    const familyId = STRANDED_FAMILY_IDS.get(id.replace(MOB_LEVEL, "")) ?? id;
    // Hypixel sends a count too big for it as a negative number.
    counts.set(familyId, add(counts.get(familyId) ?? 0, Math.max(count, 0)));
  }

  return counts;
}

function getFamily(
  { ids, cap, bracket }: BestiaryFamily,
  kills: Map<string, number>
): BestiaryFamilyView {
  const total = add(...ids.map((id) => kills.get(id) ?? 0));
  return { kills: total, ...getBestiaryTier(total, cap, BESTIARY.brackets[bracket]) };
}

export function getBestiary(member: APIData): BestiarySection {
  const kills = countKills(member.bestiary?.kills ?? {});

  const pages = BESTIARY.pages.map(({ category, name, families }) => ({
    category,
    name,
    families: families.map((family) => getFamily(family, kills)),
  }));

  const families = pages.flatMap(({ families }) => families);
  const tiers = add(...families.map(({ tier }) => tier));

  // Some members claimed a higher milestone in game than their tiers give.
  const claimed = member.bestiary?.milestone?.last_claimed_milestone ?? 0;

  return {
    milestone: Math.max(Math.floor(tiers / 10), claimed),
    tiers,
    maxTiers: add(...families.map(({ maxTier }) => maxTier)),
    maxed: families.filter(({ tier, maxTier }) => tier === maxTier).length,
    total: families.length,
    pages,
  };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getBestiaryTier", () => {
    it("should count the bracket's tiers reached, up to the family's cap", () => {
      const bracket = [10, 20, 50, 100, 250];
      expect(getBestiaryTier(0, 100, bracket)).toEqual({ tier: 0, maxTier: 4 });
      expect(getBestiaryTier(20, 100, bracket)).toEqual({ tier: 2, maxTier: 4 });
      expect(getBestiaryTier(5000, 100, bracket)).toEqual({ tier: 4, maxTier: 4 });
    });
  });

  suite("countKills", () => {
    it("should add a Stranded profile's kills at any level to the mob's first family", () => {
      const kills = { enderman_1: 2, island_enderman_1: 3, island_enderman_20: 4 };
      expect(countKills(kills)).toEqual(new Map([["enderman_1", 9]]));
    });

    it("should count an overflowed kill count as zero", () => {
      expect(countKills({ zombie_1: -5, island_zombie_2: 3 })).toEqual(new Map([["zombie_1", 3]]));
    });
  });
}
