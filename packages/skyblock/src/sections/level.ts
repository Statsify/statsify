/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  PET_RARITIES,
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
import type { ItemCost, ItemTexture, ItemsResource, Level, PriceMap } from "#types";

export interface SkyBlockLevelSection {
  level: Level;
  pricesAsOf: number;
  market: boolean;
  sources: {
    // A pet's id is its price key, or its type when it has no market.
    id: string;
    name: string;
    xp: number;
    outsideBag: boolean;
    cost?: ItemCost;
    coinsPerXp?: number;
    texture: ItemTexture;
  }[];
}

type Source = SkyBlockLevelSection["sources"][number];

const compareSources = (a: Source, b: Source) =>
  Number(b.outsideBag) - Number(a.outsideBag) ||
  (a.coinsPerXp ?? Infinity) - (b.coinsPerXp ?? Infinity) ||
  b.xp - a.xp ||
  a.name.localeCompare(b.name);

const getGainOverHighest = (current: number, highest: number | undefined, added: number) =>
  Math.max(0, current + added - Math.max(current, highest ?? 0));

function getAccessorySources(
  member: APIData,
  items: ItemsResource,
  prices: PriceMap,
  market: boolean
) {
  const accessories = getAccessorySteps(member, items, prices, market);
  if (!accessories) return [];

  const { accessoryPower, highestAccessoryPower, steps } = accessories;
  const candidates = steps.map((step) => {
    const gain = getGainOverHighest(accessoryPower, highestAccessoryPower, step.accessoryPower);
    const xp = gain * SKYBLOCK_XP.accessory_bag_xp;
    const source: Source = {
      id: step.id,
      name: step.name,
      xp,
      outsideBag: step.outsideBag,
      cost: step.cost,
      coinsPerXp: step.cost && step.cost.coins / xp,
      texture: step.texture,
    };
    return source;
  });

  const ranked = candidates.filter(({ xp }) => xp > 0).toSorted(compareSources);

  // An unpriced step still wins its chain and hides the steps under it.
  return keepBestPerChain(ranked).filter(({ outsideBag, cost }) => !market || outsideBag || cost);
}

function getPetSources(member: APIData, prices: PriceMap, market: boolean) {
  const score = getPetScore(member);
  const getPetXp = (points: number) =>
    getGainOverHighest(score, member.leveling?.highest_pet_score, points) *
    SKYBLOCK_XP.pet_score_xp;

  const owned = new Set<string>((member.pets_data?.pets ?? []).map(({ type }: APIData) => type));
  const montezuma = member.rift?.dead_cats?.montezuma;
  if (montezuma) owned.add(montezuma.type);

  if (!market) {
    const sources: Source[] = [];
    for (const [type, heads] of Object.entries(PET_TEXTURES.pets)) {
      const tier = PET_RARITIES.findLast((scored) => heads[scored]);
      if (!tier || owned.has(type)) continue;

      const xp = getPetXp(getPetScorePoints(tier));
      if (xp === 0) continue;

      sources.push({
        id: type,
        name: `${prettify(tier)} ${getPetName(type)}`,
        xp,
        outsideBag: false,
        texture: getPetTexture(type, tier),
      });
    }

    return sources;
  }

  const best = new Map<string, Source>();
  for (const [key, entry] of Object.entries(prices.entries)) {
    const pet = parsePetKey(key);
    const cost = getItemCost(entry);
    if (!pet || !cost || owned.has(pet.type)) continue;

    const maxed = pet.level === getPetMaxLevel(pet.type);
    const xp = getPetXp(getPetScorePoints(pet.rarity) + Number(maxed));
    if (xp === 0) continue;

    const source: Source = {
      id: key,
      name: getPetKeyName(pet),
      xp,
      outsideBag: false,
      cost,
      coinsPerXp: cost.coins / xp,
      texture: getPetTexture(pet.type, pet.rarity),
    };

    const kept = best.get(pet.type);
    if (!kept || compareSources(source, kept) < 0) best.set(pet.type, source);
  }

  return [...best.values()];
}

export function getSkyBlockLevel(
  member: APIData,
  items: ItemsResource,
  prices: PriceMap,
  market: boolean
): SkyBlockLevelSection {
  const sources = [
    ...getAccessorySources(member, items, prices, market),
    ...getPetSources(member, prices, market),
  ];

  return {
    level: toSkyBlockLevel(member.leveling?.experience ?? 0),
    pricesAsOf: prices.asOf,
    market,
    sources: sources.toSorted(compareSources),
  };
}
