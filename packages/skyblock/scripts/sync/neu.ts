/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { KUUDRA_TIERS, type Stats } from "#types";
import { removeFormatting, type APIData } from "@statsify/util";
import { getSkinHash } from "#textures";
import { parseStatName } from "#lore";
import type { BestiaryFamily } from "#data";

// player_data.perks spells NEU's eagle_advantage as eagles_advantage.
const API_PERK_IDS: Record<string, string> = {
  eagle_advantage: "eagles_advantage",
};

// NEU keys milestones by crop name, but the Garden uses collection ids.
const GARDEN_CROPS: Record<string, string> = {
  CARROT: "CARROT_ITEM",
  COCOA_BEANS: "INK_SACK:3",
  MUSHROOM: "MUSHROOM_COLLECTION",
  NETHER_WART: "NETHER_STALK",
  POTATO: "POTATO_ITEM",
  SUNFLOWER: "DOUBLE_PLANT",
};

const WHEAT_TIERS = { 21: 325_000, 23: 500_000 };

const CANE_TIERS = { 21: 650_000, 23: 1_000_000 };

const COCOA_TIERS = {
  3: 250,
  4: 500,
  5: 1000,
  6: 2000,
  7: 4000,
  9: 10_000,
  11: 20_000,
  12: 25_000,
  14: 50_000,
  15: 100_000,
  17: 200_000,
  19: 500_000,
  21: 1_000_000,
  22: 1_300_000,
  23: 1_600_000,
  24: 2_000_000,
};

// The wiki's Garden pages fix NEU's milestones, by tier.
const MILESTONE_FIXES: Record<string, Record<number, number>> = {
  WHEAT: WHEAT_TIERS,
  PUMPKIN: WHEAT_TIERS,
  MUSHROOM: WHEAT_TIERS,
  SUNFLOWER: WHEAT_TIERS,
  MOONFLOWER: WHEAT_TIERS,
  SUGAR_CANE: CANE_TIERS,
  CACTUS: CANE_TIERS,
  WILD_ROSE: CANE_TIERS,
  COCOA_BEANS: COCOA_TIERS,
  NETHER_WART: COCOA_TIERS,
  MELON: {
    5: 1800,
    20: 1_200_000,
    21: 1_600_000,
    23: 2_500_000,
    24: 3_200_000,
  },
};

export const skullHash = (nbt: string) => {
  const value = /Value:"([\w+/=]+)"/.exec(nbt)?.[1];
  return value && getSkinHash(value);
};

export function readTreeLayout(layout: APIData, tree: "hotm" | "hotf") {
  return Object.fromEntries(
    Object.entries<APIData>(layout[tree].perks).map(([id, { x, y, maxLevel }]) => [
      id,
      { x, y, maxLevel },
    ])
  );
}

export function readHoppity({ hoppity }: APIData) {
  return Object.fromEntries(
    Object.entries<APIData>(hoppity.rarities).map(([rarity, { rabbits }]) => [rarity, rabbits])
  );
}

// NEU's families leave out these kill ids, which the saves have.
const MISSING_KILL_IDS: Record<string, string[]> = {
  "Cretan Bull": ["cretan_bull_95"],
  "Emerald Slime": ["emerald_slime_15"],
  "Minos Hunter": ["minos_hunter_80"],
  "Stranded Nymph": ["stranded_nymph_95"],
};

function getBestiaryBrackets({ brackets, bracketSets }: APIData) {
  const all: Record<string, number[]> = { ...brackets };

  for (const [set, tiers] of Object.entries<APIData>(bracketSets)) {
    for (const [n, kills] of Object.entries<number[]>(tiers)) all[`${set}_${n}`] = kills;
  }

  return all;
}

function getFamilyBracket(
  brackets: Record<string, number[]>,
  { name, cap }: { name: string; cap: number },
  given: string
) {
  if (brackets[given].includes(cap)) return given;

  const ending = Object.keys(brackets).filter(
    (key) => key.startsWith("CRITTERS_") && brackets[key].at(-1) === cap
  );

  if (ending.length !== 1) {
    throw new Error(
      `bestiary: ${name}'s cap ${cap} isn't a step of ${given} or the end of one critter bracket`
    );
  }

  return ending[0];
}

// The wiki's bracket and cap, where NEU still has the old ones.
const WIKI_FAMILIES: Record<string, { bracket: number; cap: number }> = {
  "Water Hydra": { bracket: 8, cap: 50 },
};

function getBestiaryFamilies(brackets: Record<string, number[]>, mobs: APIData[] = []) {
  return mobs.map((mob) => {
    const name = removeFormatting(mob.name);
    const family: APIData = { ...mob, ...WIKI_FAMILIES[name] };
    const { mobs: ids, cap, bracket, bracketType } = family;
    const given = bracketType ? `${bracketType}_${bracket}` : String(bracket);

    return {
      name,
      ids: [...ids, ...(MISSING_KILL_IDS[name] ?? [])],
      cap,
      bracket: getFamilyBracket(brackets, { name, cap }, given),
    };
  });
}

// The Fishing and Critter Safari pages list their subpages under a category.
export function readBestiary({ brackets, bracketSets, ...islands }: APIData) {
  const all = getBestiaryBrackets({ brackets, bracketSets });

  const pages: { category?: string; name: string; families: BestiaryFamily[] }[] = [];

  for (const page of Object.values<APIData>(islands)) {
    if (!page.hasSubcategories) {
      pages.push({ name: page.name, families: getBestiaryFamilies(all, page.mobs) });
      continue;
    }

    for (const { name, mobs } of Object.values<APIData>(page)) {
      if (mobs) {
        pages.push({ category: page.name, name, families: getBestiaryFamilies(all, mobs) });
      }
    }
  }

  return { brackets: all, pages };
}

export function readKuudraKeys(items: APIData[]) {
  const keys: Record<string, string> = {};

  for (const { internalname, nbttag } of items) {
    // The basic tier's key is KUUDRA_TIER_KEY.
    const tier = /^KUUDRA_(?:(\w+)_)?TIER_KEY$/.exec(internalname);
    const hash = tier && skullHash(nbttag);
    if (tier && hash) keys[tier[1]?.toLowerCase() ?? "none"] = hash;
  }

  const keyless = KUUDRA_TIERS.filter((tier) => !keys[tier]);

  if (keyless.length > 0) {
    throw new Error(`no Kuudra key head for ${keyless.join(", ")}`);
  }

  return keys;
}

export function readTrophyNames(trophyFish: APIData, items: APIData[]) {
  const fish = new Set(Object.keys(trophyFish));
  const names: Record<string, string> = {};

  for (const { internalname, displayname } of items) {
    // For example "§fSulphur Skitter §8§lBRONZE" for SULPHUR_SKITTER_BRONZE.
    const trophy = /^(\w+)_BRONZE$/.exec(internalname);

    if (trophy && fish.has(trophy[1])) {
      names[trophy[1]] = removeFormatting(displayname).replace(/ BRONZE$/, "");
    }
  }

  return names;
}

export function readEssenceShops(shops: APIData) {
  const maxLevels: APIData = {};

  for (const [shop, perks] of Object.entries<APIData>(shops)) {
    const type = shop.replace("ESSENCE_", "");
    maxLevels[type] = {};

    for (const [id, { costs }] of Object.entries<APIData>(perks)) {
      maxLevels[type][API_PERK_IDS[id] ?? id] = costs.length;
    }
  }

  // The wiki gives the Sun Gecko shop's one perk, which NEU lacks.
  maxLevels.SUN_GECKO = { blessing_of_time: 3 };

  return maxLevels;
}

export function readGarden(garden: APIData) {
  return {
    gardenExp: garden.garden_exp,
    cropMilestones: Object.fromEntries(
      Object.entries<number[]>(garden.crop_milestones).map(([crop, tiers]) => [
        GARDEN_CROPS[crop] ?? crop,
        tiers.map((amount, i) => MILESTONE_FIXES[crop]?.[i + 1] ?? amount),
      ])
    ),
    plots: Object.keys(garden.plots).length,
    cropUpgrades: garden.crop_upgrades.length,
    composterUpgrades: Object.fromEntries(
      Object.entries<APIData>(garden.composter_upgrades).map(([id, levels]) => [
        id,
        Object.keys(levels).length,
      ])
    ),
  };
}

// A heading's stats run until the next empty line.
function readPowerStats(lore: string[], headingAt: number) {
  const stats: Stats = {};

  for (const line of lore.slice(headingAt + 1, lore.indexOf("", headingAt))) {
    const [, value, name] = /^§.([+-][\d.]+)\S* (.+)$/.exec(line)!;
    const stat = parseStatName(name);

    if (!stat) throw new Error(`unknown power stone stat ${name}`);

    stats[stat] = Number(value);
  }

  return stats;
}

function readPowerStone(lore: string[]) {
  const text = lore.map(removeFormatting);
  const name = /unlock the (.+?) power\./.exec(text.join(" "))?.[1];
  const statsAt = text.findIndex((line) => /^At \d+ Accessory Power:$/.test(line));

  if (!name || statsAt === -1) return;

  const bonusAt = text.indexOf("Unique Power Bonus:");

  const power = {
    accessoryPower: Number(/\d+/.exec(text[statsAt])![0]),
    stats: readPowerStats(lore, statsAt),
    bonus: bonusAt === -1 ? {} : readPowerStats(lore, bonusAt),
  };

  return [name.toLowerCase().replaceAll(" ", "_"), power] as const;
}

export const readPowers = (items: APIData[]) =>
  Object.fromEntries(
    items.map(({ lore }) => readPowerStone(lore ?? [])).filter((stone) => stone !== undefined)
  );
