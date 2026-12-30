/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { KUUDRA_TIERS, type PowerStat } from "#types";
import { removeFormatting, type APIData } from "@statsify/util";
import { getSkinHash } from "#textures";

// player_data.perks spells NEU's eagle_advantage as eagles_advantage.
const API_PERK_IDS: Record<string, string> = {
  eagle_advantage: "eagles_advantage",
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

// NEU lists these sea creatures on their island's page, not under Fishing.
const ISLAND_SEA_CREATURES: Record<string, string[]> = {
  "Lotus Atoll": [
    "Atoll Croaker",
    "Drowned Captain",
    "Frog Prince",
    "Lotus Guardian",
    "Puddle Jumper",
    "gorF",
  ],
  "Moonglade Marsh": [
    "Bogged",
    "Ent",
    "Nessie",
    "Stridersurfer",
    "Tadgang",
    "The Loch Emperor",
    "Wetwing",
  ],
  "Torrhus Canyon": ["Brineling", "Giant Isopod", "Haggard", "Silkbreeze", "Sprawl", "Torrid"],
};

export function readSeaCreatures(bestiary: APIData) {
  return Object.values<APIData>(bestiary)
    .flatMap((page) =>
      page.name === "Fishing"
        ? Object.values<APIData>(page).flatMap((sub) => sub.mobs ?? [])
        : (page.mobs ?? []).filter(({ name }: APIData) =>
            ISLAND_SEA_CREATURES[page.name]?.includes(removeFormatting(name))
          )
    )
    .map(({ name, mobs }: APIData) => ({ name: removeFormatting(name), ids: mobs }));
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

// A heading's stats run until the next empty line.
function readPowerStats(lore: string[], headingAt: number): PowerStat[] {
  return lore.slice(headingAt + 1, lore.indexOf("", headingAt)).map((line) => {
    const [, color, value, name] = /^(§.)([+-][\d.]+)\S* (.+)$/.exec(line)!;

    return { name, color, value: Number(value) };
  });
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
    bonus: bonusAt === -1 ? [] : readPowerStats(lore, bonusAt),
  };

  return [name.toLowerCase().replaceAll(" ", "_"), power] as const;
}

export const readPowers = (items: APIData[]) =>
  Object.fromEntries(
    items.map(({ lore }) => readPowerStone(lore ?? [])).filter((stone) => stone !== undefined)
  );
