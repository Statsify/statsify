/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  PET_RARITIES,
  getLeveledPet,
  getPetMaxLevel,
  getPetScore,
  getPetScorePoints,
  toSkyBlockLevel,
} from "#leveling";
import { PET_TEXTURES, SKYBLOCK_XP, getPetName } from "#data";
import { getAccessorySteps, keepBestPerChain } from "./accessories.ts";
import { getItemCost } from "#prices";
import { getPetKeyName, parsePetKey } from "#price-keys";
import { getPetTexture } from "#textures";
import { prettify, type APIData } from "@statsify/util";
import type { ItemTexture, ItemsResource, Level, PriceMap, Rarity } from "#types";

export interface SkyBlockLevelSection {
  level: Level;
  pricesAsOf: number;
  market: boolean;
  bagReadable: boolean;
  sources: {
    // A pet's id is its price key, or its type when it has no market.
    id: string;
    name: string;
    xp: number;
    outsideBag: boolean;
    cost?: number;
    coinsPerXp?: number;
    texture: ItemTexture;
  }[];
}

type Source = SkyBlockLevelSection["sources"][number];

const SOURCES_LIMIT = 12;

const compareSources = (a: Source, b: Source) =>
  Number(b.outsideBag) - Number(a.outsideBag) ||
  (a.coinsPerXp ?? Infinity) - (b.coinsPerXp ?? Infinity) ||
  b.xp - a.xp ||
  a.name.localeCompare(b.name);

const getGainOverHighest = (current: number, highest: number | undefined, added: number) =>
  Math.max(0, current + added - Math.max(current, highest ?? 0));

async function getAccessorySources(
  member: APIData,
  items: ItemsResource,
  prices: PriceMap,
  market: boolean
) {
  const accessories = await getAccessorySteps(member, items, prices, market);

  if (!accessories) return null;

  const { bag, steps } = accessories;
  const highest = member.accessory_bag_storage?.highest_magical_power;
  const candidates = steps.map((step): Source => {
    const gain = getGainOverHighest(bag.accessoryPower, highest, step.accessoryPower);
    const xp = gain * SKYBLOCK_XP.accessory_bag_xp;

    return {
      id: step.id,
      name: step.name,
      xp,
      outsideBag: step.outsideBag,
      cost: step.cost,
      coinsPerXp: step.cost === undefined ? undefined : step.cost / xp,
      texture: step.texture,
    };
  });

  const ranked = candidates.filter(({ xp }) => xp > 0).toSorted(compareSources);

  return keepBestPerChain(ranked).filter(
    ({ outsideBag, cost }) => !market || outsideBag || cost !== undefined
  );
}

interface PetOption {
  id: string;
  type: string;
  name: string;
  rarity: Rarity;
  points: number;
  cost?: number;
}

function getMarketPets(prices: PriceMap) {
  const options: PetOption[] = [];

  for (const [key, entry] of Object.entries(prices.entries)) {
    const pet = parsePetKey(key);
    const cost = getItemCost(entry);

    if (!pet || cost === undefined) continue;

    const { type, rarity, level } = pet;
    const rarityPoints = getPetScorePoints(rarity);

    if (rarityPoints === 0) continue;

    const points = rarityPoints + Number(level === getPetMaxLevel(type));

    options.push({ id: key, type, name: getPetKeyName(pet), rarity, points, cost });
  }

  return options;
}

// Bingo profiles start with the Bingo pet, and Montezuma stays in the Rift without a pet score.
const UNAVAILABLE_PETS = ["BINGO", "FRACTURED_MONTEZUMA_SOUL"];

export const AVAILABLE_PETS = Object.entries(PET_TEXTURES.pets).filter(
  ([type]) => !UNAVAILABLE_PETS.includes(type)
);

// A Wisp is one pet whose type changes at each upgrade.
export const getPetFamily = (type: string) => (type.endsWith("_WISP") ? "WISP" : type);

function getHighestRarityPets() {
  const options: PetOption[] = [];

  for (const [type, heads] of AVAILABLE_PETS) {
    const rarity = PET_RARITIES.findLast((scored) => heads[scored]);

    if (!rarity) continue;

    const name = `${prettify(rarity)} ${getPetName(type)}`;
    options.push({ id: type, type, name, rarity, points: getPetScorePoints(rarity) });
  }

  return options;
}

function getPetSources(member: APIData, prices: PriceMap, market: boolean) {
  const raw: APIData[] = member.pets_data?.pets ?? [];
  const pets = raw.map(getLeveledPet);
  const score = getPetScore(pets);
  const highest = member.leveling?.highest_pet_score;

  const owned = new Set(pets.map(({ type }) => getPetFamily(type)));

  const options = market ? getMarketPets(prices) : getHighestRarityPets();
  const bestByFamily = new Map<string, Source>();

  for (const { id, type, name, rarity, points, cost } of options) {
    const xp = getGainOverHighest(score, highest, points) * SKYBLOCK_XP.pet_score_xp;
    const family = getPetFamily(type);

    if (owned.has(family) || xp === 0) continue;

    const source: Source = {
      id,
      name,
      xp,
      outsideBag: false,
      cost,
      coinsPerXp: cost === undefined ? undefined : cost / xp,
      texture: getPetTexture(type, rarity),
    };

    const best = bestByFamily.get(family);

    if (!best || compareSources(source, best) < 0) bestByFamily.set(family, source);
  }

  return [...bestByFamily.values()];
}

export async function getSkyBlockLevel(
  member: APIData,
  items: ItemsResource,
  prices: PriceMap,
  market: boolean
): Promise<SkyBlockLevelSection> {
  const accessorySources = await getAccessorySources(member, items, prices, market);
  const sources = [...(accessorySources ?? []), ...getPetSources(member, prices, market)];

  return {
    level: toSkyBlockLevel(member.leveling?.experience ?? 0),
    pricesAsOf: prices.asOf,
    market,
    bagReadable: accessorySources !== null,
    sources: sources.toSorted(compareSources).slice(0, SOURCES_LIMIT),
  };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getGainOverHighest", () => {
    it("should count only what passes the highest score reached", () => {
      expect(getGainOverHighest(100, 150, 80)).toBe(30);
      expect(getGainOverHighest(100, 150, 40)).toBe(0);
    });

    it("should count all of it from the highest score up", () => {
      expect(getGainOverHighest(100, undefined, 40)).toBe(40);
      expect(getGainOverHighest(200, 150, 40)).toBe(40);
    });
  });
}
