/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PET_ITEMS, PET_STATS, PET_TEXTURES, getPetName } from "#data";
import {
  PET_SKIN_PREFIX,
  RARITIES,
  type ItemTexture,
  type ItemsResource,
  type Level,
  type PlayerStat,
  type PriceMap,
  type Rarity,
  type Stats,
  toRecord,
} from "#types";
import { getLeveledPet, getPetScore, getPetScorePoints } from "#leveling";
import { add } from "@statsify/math";
import { getPetTexture, getResourceTexture } from "#textures";
import { sumStats } from "#lore";
import { petKey } from "#price-keys";
import type { APIData } from "@statsify/util";

export interface PetsSection {
  score: number;
  active?: PetView;
  pets: PetView[];
  totalXp: number;
  skinned: number;
  candyUsed: number;
  activeStats?: Stats;
}

interface MissingPet {
  type: string;
  name: string;
  rarity: Rarity;
  price?: number;
  points: number;
  texture: ItemTexture;
}

export interface MissingPetsSection {
  pricesAsOf: number;
  market: boolean;
  // Priced pets come cheapest first, then the rest by name.
  pets: MissingPet[];
  count: number;
}

export interface PetView {
  uuid?: string;
  type: string;
  name: string;
  rarity: Rarity;
  level: Level;
  heldItem?: string;
  heldItemTexture?: ItemTexture;
  skinColor?: string;
  skinRarity?: Rarity;
  candyUsed: number;
  active: boolean;
  texture: ItemTexture;
}

function getSkinColor(
  skin: string,
  items: ItemsResource
): Pick<PetView, "skinColor" | "skinRarity"> {
  const color = PET_TEXTURES.skinColors[skin];
  if (color) return { skinColor: color };

  return { skinRarity: items.items[`${PET_SKIN_PREFIX}${skin}`]?.tier };
}

function toPetView(pet: APIData, items: ItemsResource): PetView {
  const { rarity, level } = getLeveledPet(pet);
  const heldItem = pet.heldItem ? items.items[pet.heldItem] : undefined;

  return {
    uuid: pet.uuid ?? undefined,
    type: pet.type,
    name: getPetName(pet.type),
    rarity,
    level,
    heldItem: pet.heldItem ?? undefined,
    heldItemTexture: heldItem && getResourceTexture(heldItem),
    ...(pet.skin && getSkinColor(pet.skin, items)),
    candyUsed: pet.candyUsed ?? 0,
    active: pet.active,
    texture: getPetTexture(pet.type, rarity, { skin: pet.skin, items }),
  };
}

function getBaseStats(type: string, rarity: Rarity, level: number): Stats {
  const table = PET_STATS[type]?.[rarity];

  if (!table) return {};

  const [from, to] = table.levels ?? [1, 100];

  // A dragon below its table's first level is an egg with no stats.
  if (level < from) return {};

  const progress = (Math.min(level, to) - from) / (to - from);
  const names = Object.keys({ ...table.first, ...table.last }) as PlayerStat[];

  return toRecord(names, (stat) => {
    const first = table.first[stat] ?? 0;
    const last = table.last[stat] ?? 0;

    return first + (last - first) * progress;
  });
}

function getPetStats(pet: PetView): Stats {
  const item = pet.heldItem ? PET_ITEMS[pet.heldItem] : undefined;
  const base = getBaseStats(pet.type, pet.rarity, pet.level.level);
  const boosted: Stats = {};

  for (const [stat, value] of Object.entries(base) as [PlayerStat, number][]) {
    const percent = (item?.allPetStats ?? 0) + (item?.petStats?.[stat] ?? 0);
    boosted[stat] = value * (1 + percent / 100);
  }

  return sumStats([boosted, item?.stats ?? {}]);
}

export function getPets(member: APIData, items: ItemsResource): PetsSection {
  const raw: APIData[] = member.pets_data?.pets ?? [];
  const pets = raw.map((pet) => toPetView(pet, items));
  const score = getPetScore(pets);

  // The Rift keeps Montezuma apart, and its active means summoned there.
  const montezuma = member.rift?.dead_cats?.montezuma;

  if (montezuma) pets.push(toPetView({ ...montezuma, active: false }, items));

  pets.sort(
    (a, b) =>
      Number(b.active) - Number(a.active) ||
      RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity) ||
      b.level.xp - a.level.xp
  );

  const active = pets.find((pet) => pet.active);

  return {
    score,
    active,
    pets,
    totalXp: member.player_stats?.pets?.total_exp_gained ?? 0,
    skinned: raw.filter((pet) => pet.skin).length,
    candyUsed: add(...pets.map(({ candyUsed }) => candyUsed)),
    activeStats: active && getPetStats(active),
  };
}

const MISSING_PETS_LIMIT = 12;

// Bingo profiles start with the Bingo pet, and Montezuma stays in the Rift without a pet score.
const UNAVAILABLE_PETS = ["BINGO", "FRACTURED_MONTEZUMA_SOUL"];

const AVAILABLE_PETS = Object.entries(PET_TEXTURES.pets).filter(
  ([type]) => !UNAVAILABLE_PETS.includes(type)
);

// A Wisp is one pet whose type changes at each upgrade.
const getPetFamily = (type: string) => (type.endsWith("_WISP") ? "WISP" : type);

type MissingType = Pick<MissingPet, "type" | "rarity" | "price">;

function getCheapestRarity(type: string, rarities: Partial<Record<Rarity, string>>, map: PriceMap) {
  let cheapest: { rarity: Rarity; price: number } | undefined;

  for (const rarity of Object.keys(rarities) as Rarity[]) {
    const entry = map.entries[petKey({ tier: rarity, type }, 1)];
    if (getPetScorePoints(rarity) === 0 || !entry) continue;

    if (!cheapest || entry.coins < cheapest.price) {
      cheapest = { rarity, price: entry.coins };
    }
  }

  return cheapest;
}

const toMissingPet = ({ type, rarity, price }: MissingType, items: ItemsResource): MissingPet => ({
  type,
  name: getPetName(type),
  rarity,
  price,
  points: getPetScorePoints(rarity),
  texture: getPetTexture(type, rarity, { items }),
});

export function getMissingPets(
  member: APIData,
  map: PriceMap,
  items: ItemsResource,
  market: boolean
): MissingPetsSection {
  const counted = new Set<string>(
    member.pets_data?.pets?.map(({ type }: APIData) => getPetFamily(type))
  );
  const priced: (MissingType & { price: number })[] = [];
  const unpriced: MissingType[] = [];

  for (const [type, rarities] of AVAILABLE_PETS) {
    const family = getPetFamily(type);

    if (counted.has(family)) continue;

    counted.add(family);

    const cheapest = market ? getCheapestRarity(type, rarities, map) : undefined;

    if (cheapest) {
      priced.push({ type, ...cheapest });
      continue;
    }

    const rarity = RARITIES.find((rarity) => rarity in rarities && getPetScorePoints(rarity) > 0);

    if (rarity) unpriced.push({ type, rarity });
  }

  const missing = [
    ...priced.toSorted((a, b) => a.price - b.price),
    ...unpriced.toSorted((a, b) => getPetName(a.type).localeCompare(getPetName(b.type))),
  ];

  return {
    pricesAsOf: map.asOf,
    market,
    pets: missing.slice(0, MISSING_PETS_LIMIT).map((pet) => toMissingPet(pet, items)),
    count: missing.length,
  };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getBaseStats", () => {
    it("should grow a stat evenly from the pet's first level to its last", () => {
      expect(getBaseStats("ROCK", "COMMON", 1).defense).toBe(2);
      expect(getBaseStats("ROCK", "COMMON", 100).defense).toBe(200);
    });

    it("should give a dragon no stats as an egg and stop at level 200", () => {
      expect(getBaseStats("GOLDEN_DRAGON", "LEGENDARY", 100)).toEqual({});
      expect(getBaseStats("GOLDEN_DRAGON", "LEGENDARY", 101).strength).toBe(25);
      expect(getBaseStats("GOLDEN_DRAGON", "LEGENDARY", 201).strength).toBe(50);
    });
  });
}
