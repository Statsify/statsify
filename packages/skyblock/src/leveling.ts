/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PETS } from "#data";
import { type Level, RARITIES, type Rarity } from "#types";
import { add } from "@statsify/math";
import type { APIData } from "@statsify/util";

const SKYBLOCK_XP_PER_LEVEL = 100;

const PET_RARITIES = RARITIES.slice(0, 6);

const COSTS_TO_LEVEL_100 = 99;

interface LevelOptions {
  overflow?: boolean;
}

export function getLevel(
  xp: number,
  costs: number[],
  maxLevel: number,
  { overflow = false }: LevelOptions = {}
): Level {
  const cap = overflow ? costs.length : Math.min(maxLevel, costs.length);
  let level = 0;
  let xpCurrent = xp;

  while (level < cap && xpCurrent >= costs[level]) {
    xpCurrent -= costs[level];
    level++;
  }

  let xpForNext = level < cap ? costs[level] : undefined;

  if (overflow && level === costs.length) {
    xpForNext = costs.at(-1)!;
    level += Math.floor(xpCurrent / xpForNext);
    xpCurrent %= xpForNext;
  }

  return {
    level,
    maxLevel,
    xp,
    xpCurrent,
    xpForNext,
    progress: xpForNext === undefined ? 1 : xpCurrent / xpForNext,
  };
}

export const getFractionalLevel = ({ level, progress, xpForNext }: Level) =>
  level + (xpForNext === undefined ? 0 : progress);

export const toLevelCosts = (thresholds: number[]) =>
  thresholds.map((threshold, i) => threshold - (thresholds[i - 1] ?? 0));

export const countTiersReached = (amount: number, thresholds: number[]) =>
  thresholds.filter((needed) => amount >= needed).length;

export function toSkyBlockLevel(xp: number): Level {
  const level = Math.floor(xp / SKYBLOCK_XP_PER_LEVEL);
  const xpCurrent = xp % SKYBLOCK_XP_PER_LEVEL;

  return {
    level,
    maxLevel: level + 1,
    xp,
    xpCurrent,
    xpForNext: SKYBLOCK_XP_PER_LEVEL,
    progress: xpCurrent / SKYBLOCK_XP_PER_LEVEL,
  };
}

export function getBoostedRarity(pet: APIData): Rarity {
  const rarity = pet.tier as Rarity;

  if (pet.heldItem !== "PET_ITEM_TIER_BOOST") return rarity;

  const highest = pet.type === "BINGO" ? "MYTHIC" : "LEGENDARY";
  const index = RARITIES.indexOf(rarity);

  return index < RARITIES.indexOf(highest) ? RARITIES[index + 1] : rarity;
}

// A boosted Bingo pet is Mythic, which has no offset of its own.
function getPetOffset(type: string, rarity: Rarity) {
  const offsets = PETS.customPetLeveling[type]?.rarityOffset;

  if (!offsets) return PETS.petRarityOffset[rarity];

  const highest = PET_RARITIES.findLast((candidate) => candidate in offsets)!;

  return offsets[rarity] ?? offsets[highest];
}

export function getPetLevel(pet: APIData, rarity = getBoostedRarity(pet)): Level {
  const offset = getPetOffset(pet.type, rarity);

  if (offset === undefined) throw new Error(`No pet level offset for ${pet.type} at ${rarity}`);

  const { petLevels: costsPast100 = [], maxLevel = 100 } = PETS.customPetLeveling[pet.type] ?? {};
  const costs = [...PETS.petLevels.slice(offset, offset + COSTS_TO_LEVEL_100), ...costsPast100];
  const zeroBased = getLevel(pet.exp, costs, maxLevel - 1);

  return { ...zeroBased, level: zeroBased.level + 1, maxLevel };
}

interface LeveledPet {
  type: string;
  rarity: Rarity;
  level: Level;
}

export function getLeveledPet(pet: APIData): LeveledPet {
  const rarity = getBoostedRarity(pet);
  return { type: pet.type, rarity, level: getPetLevel(pet, rarity) };
}

// Common scores 1 up to Mythic's 6, and every other tier 0.
export const getPetScorePoints = (tier: Rarity) => PET_RARITIES.indexOf(tier) + 1;

// A Wisp is one pet whose type changes at each upgrade.
export const getPetFamily = (type: string) => (type.endsWith("_WISP") ? "WISP" : type);

export function getPetScore(pets: LeveledPet[]) {
  const bestScores = new Map<string, number>();

  for (const { type, rarity, level } of pets) {
    const points = getPetScorePoints(rarity);

    if (points === 0) continue;

    const family = getPetFamily(type);
    const isMaxed = level.level === level.maxLevel;
    const score = isMaxed ? points + 1 : points;
    bestScores.set(family, Math.max(score, bestScores.get(family) ?? 0));
  }

  return add(...bestScores.values());
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getLevel", () => {
    it("should walk per-level costs", () => {
      expect(getLevel(0, [50, 125, 200], 3)).toMatchObject({
        level: 0,
        xpCurrent: 0,
        xpForNext: 50,
        progress: 0,
      });
      expect(getLevel(175, [50, 125, 200], 3)).toMatchObject({
        level: 2,
        xpCurrent: 0,
        xpForNext: 200,
      });
      expect(getLevel(274, [50, 125, 200], 3)).toMatchObject({
        level: 2,
        xpCurrent: 99,
        progress: 0.495,
      });
    });

    it("should stop at the max level", () => {
      expect(getLevel(10_000, [50, 125, 200], 3)).toMatchObject({
        level: 3,
        xpCurrent: 9625,
        xpForNext: undefined,
        progress: 1,
      });
      expect(getLevel(10_000, [50, 125, 200], 2)).toMatchObject({
        level: 2,
        maxLevel: 2,
      });
    });

    it("should keep going at the last cost with overflow", () => {
      expect(getLevel(10_000, [50, 125, 200], 2, { overflow: true })).toMatchObject({
        level: 51,
        maxLevel: 2,
        xpCurrent: 25,
        xpForNext: 200,
      });
    });
  });

  suite("toLevelCosts", () => {
    it("should turn thresholds into per-level costs", () => {
      expect(toLevelCosts([5, 15, 200])).toEqual([5, 10, 185]);
    });
  });

  suite("toSkyBlockLevel", () => {
    it("should gain a level every 100 XP", () => {
      expect(toSkyBlockLevel(99)).toMatchObject({ level: 0, xpCurrent: 99 });
      expect(toSkyBlockLevel(100)).toMatchObject({ level: 1, xpCurrent: 0 });
      expect(toSkyBlockLevel(12_345)).toMatchObject({ level: 123, maxLevel: 124, progress: 0.45 });
    });
  });

  suite("getFractionalLevel", () => {
    it("should add the progress below the max level", () => {
      expect(getFractionalLevel(getLevel(274, [50, 125, 200], 3))).toBe(2.495);
      expect(getFractionalLevel(getLevel(10_000, [50, 125, 200], 3))).toBe(3);
    });
  });

  suite("getPetLevel", () => {
    it("should level from the rarity's offset", () => {
      const bee = { type: "BEE", tier: "EPIC", exp: 20_000_000, active: false };
      expect(getPetLevel(bee, "EPIC").level).toBe(100);
      expect(getPetLevel(bee, "LEGENDARY")).toMatchObject({
        level: 96,
        maxLevel: 100,
      });
    });

    it("should use a custom table past 100", () => {
      const dragon = { type: "GOLDEN_DRAGON", tier: "LEGENDARY", active: false };
      expect(getPetLevel({ ...dragon, exp: 27_239_929 }).level).toBe(100);
      expect(getPetLevel({ ...dragon, exp: 27_239_930 }).level).toBe(101);
      expect(getPetLevel({ ...dragon, exp: 214_023_229 }).level).toBe(199);
      expect(getPetLevel({ ...dragon, exp: 214_023_230 })).toMatchObject({
        level: 200,
        maxLevel: 200,
        progress: 1,
      });
    });

    it("should level a boosted Bingo pet on its highest offset", () => {
      const bingo = {
        type: "BINGO",
        tier: "LEGENDARY",
        exp: 5_624_785,
        heldItem: "PET_ITEM_TIER_BOOST",
        active: false,
      };
      expect(getPetLevel(bingo).level).toBe(100);
    });
  });

  const leveledBee = (tier: string, exp: number) => getLeveledPet({ type: "BEE", tier, exp });

  suite("getPetScore", () => {
    it("should count each pet type once, at its best rarity and level", () => {
      expect(getPetScore([leveledBee("RARE", 20_000_000), leveledBee("LEGENDARY", 0)])).toBe(5);
      expect(getPetScore([leveledBee("EPIC", 0), leveledBee("EPIC", 20_000_000)])).toBe(5);
    });

    it("should count two Wisps as one pet", () => {
      const droplet = { ...leveledBee("UNCOMMON", 0), type: "DROPLET_WISP" };
      const subzero = { ...leveledBee("LEGENDARY", 0), type: "SUBZERO_WISP" };
      expect(getPetScore([droplet, subzero])).toBe(5);
    });

    it("should score nothing past Mythic", () => {
      expect(getPetScore([{ ...leveledBee("EPIC", 0), rarity: "DIVINE" }])).toBe(0);
    });
  });

  suite("getBoostedRarity", () => {
    it("should raise only a Bingo pet past Legendary", () => {
      const boosted = { tier: "LEGENDARY", heldItem: "PET_ITEM_TIER_BOOST" };
      expect(getBoostedRarity({ ...boosted, type: "BINGO" })).toBe("MYTHIC");
      expect(getBoostedRarity({ ...boosted, type: "BEE" })).toBe("LEGENDARY");
    });
  });

  suite("countTiersReached", () => {
    it("should count the thresholds an amount reaches", () => {
      expect(countTiersReached(0, [50, 100, 250])).toBe(0);
      expect(countTiersReached(99, [50, 100, 250])).toBe(1);
      expect(countTiersReached(100, [50, 100, 250])).toBe(2);
      expect(countTiersReached(1e9, [50, 100, 250])).toBe(3);
    });
  });
}
