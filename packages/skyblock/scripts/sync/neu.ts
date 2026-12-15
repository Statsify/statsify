/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { KUUDRA_TIERS, type PlayerStat, type PowerStat, type StatValue } from "#types";
import { normalizeItemText, parseStatName, parseStatRewards } from "#lore";
import { readNeuStats, sumStatValues } from "./stats.ts";
import { removeFormatting, type APIData } from "@statsify/util";
import { roundTo } from "@statsify/math";
import { skinHash } from "#textures";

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
  return value && skinHash(value);
};

// NEU writes a perk's stat as an expression like (+ 5 (* level 0.1)).
function evaluatePerkExpression(expression: string, level: number): number {
  const tokens = expression.replaceAll("(", " ( ").replaceAll(")", " ) ").trim().split(/\s+/);

  const read = (): unknown => {
    const token = tokens.shift()!;
    if (token !== "(") return token;

    const list: unknown[] = [];
    while (tokens[0] !== ")") list.push(read());
    tokens.shift();
    return list;
  };

  const run = (node: unknown): number => {
    if (!Array.isArray(node)) return node === "level" ? level : Number(node);

    const [op, ...args] = node;
    const [a, b] = args.map(run);
    if (op === "+") return a + b;
    if (op === "*") return a * b;
    if (op === "id") return a;
    if (op === "round-decimals") return roundTo(a, b);
    throw new Error(`unknown perk expression ${op}`);
  };

  return run(read());
}

// The patterns are anchored to skip a perk that grants a stat "when mining".
function readPerkStats({ lore = [], stat: expression, maxLevel }: APIData) {
  const text = removeFormatting(
    normalizeItemText(lore.filter((line: unknown) => typeof line === "string").join(" "))
  )
    .replaceAll(/[^\w{}+.' ]/g, "")
    .replaceAll(/\s+/g, " ")
    .trim();

  const fixed = /^Increase (.+) by ([\d.]+) and (.+) by ([\d.]+)\.$/.exec(text);
  if (fixed) {
    const stats: { id: PlayerStat; base: number; perLevel: number }[] = [];
    for (const [name, value] of [
      [fixed[1], fixed[2]],
      [fixed[3], fixed[4]],
    ]) {
      const id = parseStatName(name);
      if (id) stats.push({ id, base: Number(value), perLevel: 0 });
    }

    return stats.length > 0 ? stats : undefined;
  }

  const name =
    /^Grants \+?\{stats?\} (.+)\.$/.exec(text)?.[1] ??
    /^Increase (.+) by \{stat\}\.$/.exec(text)?.[1] ??
    /^You gain \{stat\} (.+)\.$/.exec(text)?.[1];
  const id = name && parseStatName(name);
  if (!id || !expression) return undefined;

  const at = (level: number) => evaluatePerkExpression(expression, level);
  const perLevel = roundTo(at(2) - at(1), 6);
  const base = roundTo(at(1) - perLevel, 6);
  if (Math.abs(base + perLevel * maxLevel - at(maxLevel)) > 1e-6) {
    throw new Error(`${expression} isn't linear in level`);
  }

  return [{ id, base, perLevel }];
}

function readNamedStats(text: string, pattern: RegExp, sign: 1 | -1) {
  const values: StatValue[] = [];
  for (const [, name, value] of text.matchAll(pattern)) {
    const stat = parseStatName(name);
    if (stat) values.push({ stat, value: sign * Number(value) });
  }

  return values;
}

function readPetItem(lore: string[]) {
  const text = removeFormatting(lore.map(normalizeItemText).join(" ")).replaceAll(/\s+/g, " ");
  const sentences = text.split(/(?<=[.!]) /);

  const flat: StatValue[] = [];
  for (const sentence of sentences) {
    if (!sentence.startsWith("Grants ")) continue;
    if (/\b(?:when|while|for each|for every|per)\b/.test(sentence)) continue;

    flat.push(
      ...parseStatRewards(sentence),
      ...readNamedStats(sentence, /reduces your \W*([A-Z][\w ]+?) by ([\d.]+)/g, -1)
    );
  }

  const raised = sentences.flatMap((sentence) => {
    const list = /^Increases (?:the|this) pet's (.+)\.$/.exec(sentence)?.[1];
    return readNamedStats(list ?? "", /\W*([A-Z][\w ]+?) by ([\d.]+)%/g, 1);
  });

  const everyStat = /Increases all pet stats by ([\d.]+)%/.exec(text)?.[1];

  const effect = {
    stats: flat.length > 0 ? sumStatValues(flat) : undefined,
    petStats: raised.length > 0 ? sumStatValues(raised) : undefined,
    allPetStats: everyStat ? Number(everyStat) : undefined,
  };

  const empty = !effect.stats && !effect.petStats && !effect.allPetStats;
  return empty ? undefined : effect;
}

export function readTreeLayout(layout: APIData, tree: "hotm" | "hotf") {
  return Object.fromEntries(
    Object.entries<APIData>(layout[tree].perks).map(([id, perk]) => [
      id,
      {
        x: perk.x,
        y: perk.y,
        maxLevel: perk.maxLevel,
        stats: readPerkStats(perk),
      },
    ])
  );
}

export function readPetItems(items: APIData[]) {
  const effects: Record<string, NonNullable<ReturnType<typeof readPetItem>>> = {};
  for (const { internalname, lore } of items) {
    // For example "§a§lUNCOMMON PET ITEM".
    const rarityLine = removeFormatting(lore?.at(-1) ?? "");
    const effect = rarityLine.endsWith("PET ITEM") && readPetItem(lore ?? []);
    if (effect) effects[internalname] = effect;
  }

  return effects;
}

// The 200-level dragons' stats run from level 101 to 200.
export function readPetnums(petnums: APIData) {
  return Object.fromEntries(
    Object.entries<APIData>(petnums).map(([type, rarities]) => [
      type,
      Object.fromEntries(
        Object.entries<APIData>(rarities).map(
          ([rarity, { 1: first, 100: last, stats_levelling_curve: curve }]) => [
            rarity,
            {
              first: readNeuStats(first.statNums),
              last: readNeuStats(last.statNums),
              levels: curve?.split(":").slice(0, 2).map(Number),
            },
          ]
        )
      ),
    ])
  );
}

export function readHoppity({ hoppity }: APIData) {
  return Object.fromEntries(
    Object.entries<APIData>(hoppity.rarities).map(([rarity, { rabbits }]) => [rarity, rabbits])
  );
}

// The wiki gives these families a bracket and cap of their own.
const WIKI_FAMILIES: Record<string, { bracket: string; cap: number }> = {
  Beeheemoth: { bracket: "CRITTERS_4", cap: 50 },
  Bogged: { bracket: "4", cap: 1000 },
  "Cretan Bull": { bracket: "5", cap: 1000 },
  Flipflopper: { bracket: "CRITTERS_2", cap: 100 },
  "Grizzly Bear": { bracket: "CRITTERS_5", cap: 25 },
  Honeyhog: { bracket: "CRITTERS_2", cap: 100 },
  Lotum: { bracket: "CRITTERS_2", cap: 100 },
  "Mithril Grubber": { bracket: "3", cap: 300 },
  "Oasis Rabbit": { bracket: "3", cap: 300 },
  "Oasis Sheep": { bracket: "3", cap: 300 },
  "Queen Ant": { bracket: "2", cap: 50 },
  "Stranded Nymph": { bracket: "5", cap: 1000 },
  Tidetot: { bracket: "CRITTERS_4", cap: 50 },
};

// NEU's families leave out these kill ids, which the saves have.
const MISSING_KILL_IDS: Record<string, string[]> = {
  "Cretan Bull": ["cretan_bull_40", "cretan_bull_70", "cretan_bull_95"],
  "Emerald Slime": ["emerald_slime_15"],
  "Minos Hunter": ["minos_hunter_25", "minos_hunter_80"],
  "Rain Slime": ["slimey_slime_50"],
  "Siamese Lynx": ["siamese_lynx_55"],
  "Stranded Nymph": ["stranded_nymph_40", "stranded_nymph_70", "stranded_nymph_95"],
  Zealot: ["zealot_special_enderman_55"],
};

function getBestiaryBrackets({ brackets, bracketSets }: APIData) {
  const all: Record<string, number[]> = {
    ...brackets,
    // The wiki has 12, 16 and 20 kills for bracket 6's tiers 7 to 9.
    6: [...brackets[6].slice(0, 6), 12, 16, 20, ...brackets[6].slice(9)],
  };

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

function getBestiaryFamilies(brackets: Record<string, number[]>, mobs: APIData[] = []) {
  return mobs.map(({ name: formatted, mobs: ids, cap, bracket, bracketType }) => {
    const name = removeFormatting(formatted);
    const wiki = WIKI_FAMILIES[name];
    const given = bracketType ? `${bracketType}_${bracket}` : String(bracket);
    return {
      name,
      ids: [...ids, ...(MISSING_KILL_IDS[name] ?? [])],
      cap: wiki?.cap ?? cap,
      bracket: wiki?.bracket ?? getFamilyBracket(brackets, { name, cap }, given),
    };
  });
}

// The Fishing and Critter Safari pages list their subpages under a category.
export function readBestiary({ brackets, bracketSets, ...islands }: APIData) {
  const all = getBestiaryBrackets({ brackets, bracketSets });

  const pages = Object.values<APIData>(islands).flatMap((page) =>
    page.hasSubcategories
      ? Object.values<APIData>(page)
          .filter((sub) => sub.mobs)
          .map((sub) => ({
            category: page.name,
            name: sub.name,
            families: getBestiaryFamilies(all, sub.mobs),
          }))
      : [{ name: page.name, families: getBestiaryFamilies(all, page.mobs) }]
  );

  return { brackets: all, pages };
}

const GRANT_TERM = /^(?:([+-][\d,.]+)[^\s\w%]? )?(?:[^\s\w] )?([A-Z][\w']*(?: [A-Z][\w']*)*)$/;

// An attribute's level I lore can grant stats, as in "Grants +0.5 Magic Find."
function readAttributeGrants(lore: string[]) {
  const lines = lore.slice(1).map((line) => removeFormatting(normalizeItemText(line)).trim());
  const end = lines.findIndex((line) => line.endsWith(".")) + 1;
  const sentence = lines.slice(0, end).join(" ").replaceAll(/\s+/g, " ");
  // A "which" clause only describes the stat.
  const list = /^Grants (.+?)(?: which [^.]+)?\.$/.exec(sentence)?.[1];
  if (!list) return;

  const grants: { stat: PlayerStat; value: number }[] = [];
  // One amount covers the stats after it, as in "+1 ☘ Mining, ☘ Farming".
  let value: number | undefined;
  for (const term of list.split(/,? and |, /)) {
    const [, amount, name] = GRANT_TERM.exec(term) ?? [];
    if (amount) value = Number(amount.replaceAll(",", ""));
    const stat = name && parseStatName(name);
    // A conditional grant, like one against some mobs, gives no stats.
    if (!stat || value === undefined) return;
    grants.push({ stat, value });
  }

  return grants;
}

// NEU still has the old names of these three attributes.
const ATTRIBUTE_NAMES: Record<string, string> = {
  almighty: "Almighty",
  pretty_clothes: "Pretty Clothes",
  visitor_bait: "Visitor Bait",
};

// shards.owned keys a shard by its bazaar name, and attributes.stacks keys an
// attribute by the internal name.
export function readAttributeShards(shards: APIData, items: APIData[]) {
  const itemsById = new Map(items.map((item) => [item.internalname, item]));

  const read = shards.attributes.map((shard: APIData) => {
    const { bazaarName, displayName, internalName } = shard;
    const item = itemsById.get(internalName);
    if (!item) throw new Error(`no NEU item for ${internalName}`);
    const { lore = [] } = item;
    // Rainbug's bazaar name is empty.
    const id = bazaarName ? bazaarName.replace(/^SHARD_/, "") : displayName.toUpperCase();
    const attribute = /^ATTRIBUTE_SHARD_(\w+);\d+$/.exec(internalName)![1].toLowerCase();
    const unconsumable = shards.unconsumable_attributes.includes(bazaarName);

    return {
      id,
      attribute,
      attributeName: ATTRIBUTE_NAMES[attribute] ?? shard.abilityName,
      rarity: shard.rarity,
      grants: readAttributeGrants(lore),
      unconsumable: unconsumable || undefined,
    };
  });

  return { levels: shards.attribute_levelling, shards: read };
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
  return {
    ...Object.fromEntries(
      Object.entries<APIData>(shops).map(([shop, perks]) => [
        shop.replace("ESSENCE_", ""),
        Object.fromEntries(
          Object.entries<APIData>(perks).map(([id, { costs }]) => [
            API_PERK_IDS[id] ?? id,
            costs.length,
          ])
        ),
      ])
    ),
    // The wiki gives the Sun Gecko shop's one perk, which NEU lacks.
    SUN_GECKO: { blessing_of_time: 3 },
  };
}

export function readGarden(garden: APIData) {
  return {
    garden_exp: garden.garden_exp,
    crop_milestones: Object.fromEntries(
      Object.entries<number[]>(garden.crop_milestones).map(([crop, tiers]) => [
        GARDEN_CROPS[crop] ?? crop,
        tiers.map((amount, i) => MILESTONE_FIXES[crop]?.[i + 1] ?? amount),
      ])
    ),
    plots: Object.keys(garden.plots).length,
    crop_upgrades: garden.crop_upgrades.length,
    composter_upgrades: Object.fromEntries(
      Object.entries<APIData>(garden.composter_upgrades).map(([id, levels]) => [
        id,
        Object.keys(levels).length,
      ])
    ),
  };
}

function readPowerStone(lore: string[]) {
  const text = lore.map(removeFormatting);
  const name = /unlock the (.+?) power\./.exec(text.join(" "))?.[1];
  const statsAt = text.findIndex((line) => /^At \d+ Accessory Power:$/.test(line));
  if (!name || statsAt === -1) return;

  const bonusAt = text.indexOf("Unique Power Bonus:");
  const readStats = (at: number): PowerStat[] =>
    lore.slice(at + 1, lore.indexOf("", at)).map((line) => {
      const [, color, value, stat] = /^(§.)([+-][\d.]+)\S* (.+)$/.exec(line)!;
      const id = parseStatName(stat);
      if (!id) throw new Error(`unknown power stone stat ${stat}`);
      return { id, name: stat, color, value: Number(value) };
    });

  const power = {
    accessoryPower: Number(/\d+/.exec(text[statsAt])![0]),
    stats: readStats(statsAt),
    bonus: bonusAt === -1 ? [] : readStats(bonusAt),
  };
  return [name.toLowerCase().replaceAll(" ", "_"), power] as const;
}

export const readPowers = (items: APIData[]) =>
  Object.fromEntries(
    items.map(({ lore }) => readPowerStone(lore ?? [])).filter((stone) => stone !== undefined)
  );
