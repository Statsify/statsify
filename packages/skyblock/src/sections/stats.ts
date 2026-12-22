/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ATTRIBUTE_SHARDS,
  HOTF_LAYOUT,
  HOTM_LAYOUT,
  PET_ITEMS,
  PET_STATS,
  STAT_TABLES,
} from "#data";
import {
  type ItemsResource,
  PLAYER_STATS,
  type PlayerStat,
  SLAYER_BOSSES,
  type SlayerBoss,
  type StatValue,
  type Stats,
} from "#types";
import type { TreeLayout, TreeNode } from "../skill-tree.ts";
import { SKILLS, type SkillsSection, getSkills } from "./skills.ts";
import { getSlayers } from "./slayers.ts";
import { add, roundTo } from "@statsify/math";
import {
  getHeldAccessories,
  getHighestTiers,
  getSelectedPowerStats,
  readBag,
} from "./accessories.ts";
import { hasDungeonStats, normalizeItemText, parsePieceBonuses, parseStatLine } from "#lore";
import { decodeInventory } from "#nbt";
import { toItemView } from "#items";
import { getAttributeLevel } from "./attributes.ts";
import { getCatacombsLevel } from "./dungeons.ts";
import { getHotf } from "./hotf.ts";
import { getHotm } from "./hotm.ts";
import { getPets, type PetView } from "./pets.ts";
import { isWeapon } from "./gear.ts";
import { toSkyBlockLevel } from "#leveling";
import type { APIData } from "@statsify/util";

interface StatTotal {
  stat: PlayerStat;
  total: number;
}

export interface StatsSection {
  stats: StatTotal[];
  weapon?: string;
  inDungeon: boolean;
  noInventory: boolean;
  noSkills: boolean;
}

// Vampire's level stats are Rift Time, a Rift-only stat.
const STAT_SLAYERS = SLAYER_BOSSES.filter(
  (boss): boss is Exclude<SlayerBoss, "vampire"> => boss !== "vampire"
);

function sumStats(all: Iterable<Stats>): Stats {
  const sum: Stats = {};

  for (const stats of all) {
    for (const [stat, value] of Object.entries(stats) as [PlayerStat, number][]) {
      sum[stat] = add(sum[stat] ?? 0, value);
    }
  }

  return sum;
}

const sumValues = (values: StatValue[]) =>
  sumStats(values.map(({ stat, value }) => ({ [stat]: value })));

const sumLevels = (levels: Stats[], level: number) => sumStats(levels.slice(0, level));

const scaleStats = (stats: Stats, factor: number): Stats =>
  Object.fromEntries(Object.entries(stats).map(([stat, value]) => [stat, value * factor]));

const getLore = (item: APIData): string[] => (item.tag?.display?.Lore ?? []).map(normalizeItemText);

function getLoreStats(items: APIData[]): Stats {
  const values: StatValue[] = [];

  for (const lore of items.map(getLore)) {
    for (const line of lore) {
      const value = parseStatLine(line);
      if (value) values.push(value);
    }

    values.push(...parsePieceBonuses(lore));
  }

  return sumValues(values);
}

const getInventoryItems = (blob: APIData | undefined) =>
  blob ? decodeInventory(blob).filter((item): item is APIData => item !== null) : [];

function getAccessoryStats(
  member: APIData,
  items: ItemsResource,
  inventoryItems: (APIData | null)[]
): Stats[] {
  const bag = readBag(member, items);

  if (!bag) return [];

  const held = getHeldAccessories(inventoryItems, items, bag.owned);
  const accessories = getHighestTiers([...bag.active, ...held]);
  const selected = member.accessory_bag_storage?.selected_power;
  const power = getSelectedPowerStats(selected, bag.accessoryPower) ?? [];

  return [
    getLoreStats(accessories.map(({ nbt }) => nbt)),
    sumValues(power.map(({ id, value }) => ({ stat: id, value }))),
  ];
}

const TUNING: { key: string; stat: PlayerStat; perPoint: number }[] = [
  { key: "health", stat: "health", perPoint: 5 },
  { key: "defense", stat: "defense", perPoint: 1 },
  { key: "walk_speed", stat: "speed", perPoint: 1.5 },
  { key: "strength", stat: "strength", perPoint: 1 },
  { key: "critical_damage", stat: "crit_damage", perPoint: 1 },
  { key: "critical_chance", stat: "crit_chance", perPoint: 0.2 },
  { key: "attack_speed", stat: "attack_speed", perPoint: 0.3 },
  { key: "intelligence", stat: "intelligence", perPoint: 2 },
];

const getTuningStats = (points: APIData) => {
  const stats: Stats = {};

  for (const { key, stat, perPoint } of TUNING) {
    stats[stat] = (points[key] ?? 0) * perPoint;
  }

  return stats;
};

function getPetStats(pet: PetView | undefined): Stats | undefined {
  if (!pet) return undefined;

  const table = PET_STATS[pet.type]?.[pet.rarity];
  const item = pet.heldItem ? PET_ITEMS[pet.heldItem] : undefined;
  const [from, to] = table?.levels ?? [1, 100];
  const progress = (Math.min(pet.level.level, to) - from) / (to - from);

  // A dragon below its table's first level is an egg with no stats.
  const keys = pet.level.level < from ? [] : Object.keys({ ...table?.first, ...table?.last });

  const own = keys.map((key) => {
    const stat = key as PlayerStat;
    const first = table?.first[stat] ?? 0;
    const last = table?.last[stat] ?? 0;
    const percent = (item?.allPetStats ?? 0) + (item?.petStats?.[stat] ?? 0);

    return {
      [stat]: (first + (last - first) * progress) * (1 + percent / 100),
    };
  });

  return sumStats([...own, item?.stats ?? {}]);
}

const ESSENCE_PERKS: Record<string, Stats> = {
  permanent_health: { health: 2 },
  permanent_defense: { defense: 1 },
  permanent_speed: { speed: 1 },
  permanent_intelligence: { intelligence: 2 },
  permanent_strength: { strength: 1 },
  unbreaking: { vitality: 1 },
  frozen_skin: { cold_resistance: 1 },
  extreme_pressure: { pressure_resistance: 3 },
  lumberjack: { foraging_fortune: 2 },
  // Its Speed and Mana Regen only count in the Rift.
  blessing_of_time: { health: 5, strength: 2, intelligence: 2, defense: 2 },
};

const getEssenceStats = (perks: APIData) =>
  sumStats(
    Object.entries(ESSENCE_PERKS).map(([perk, stats]) =>
      scaleStats(stats, Number(perks[perk] ?? 0))
    )
  );

function getTreeStats(nodes: TreeNode[], layout: TreeLayout) {
  const stats: Stats[] = [];

  for (const node of nodes) {
    if (!node.enabled) continue;

    for (const { id, base, perLevel } of layout[node.id]?.stats ?? []) {
      stats.push({ [id]: base + perLevel * node.level });
    }
  }

  return sumStats(stats);
}

const WIKI_BASE: Stats = {
  swing_range: 3,
  health_regen: 100,
  vitality: 100,
  mending: 100,
  respiration: 30,
};

const HEALTH_PER_BESTIARY_MILESTONE = 2;
const HEALTH_PER_CATACOMBS_LEVEL = 2;
const CATACOMBS_HEALTH_LEVEL_LIMIT = 50;
const HEALTH_PER_SKYBLOCK_LEVEL = 5;
const SKYBLOCK_LEVELS_PER_STRENGTH = 5;

function getProgressStats(member: APIData): Stats[] {
  const milestone = member.bestiary?.milestone?.last_claimed_milestone ?? 0;
  const catacombs = getCatacombsLevel(member).level;
  const { level } = toSkyBlockLevel(member.leveling?.experience ?? 0);

  return [
    { health: HEALTH_PER_BESTIARY_MILESTONE * milestone },
    { health: HEALTH_PER_CATACOMBS_LEVEL * Math.min(catacombs, CATACOMBS_HEALTH_LEVEL_LIMIT) },
    { health: HEALTH_PER_SKYBLOCK_LEVEL * level },
    { strength: Math.floor(level / SKYBLOCK_LEVELS_PER_STRENGTH) },
  ];
}

const PEST_CHANCE_PER_LARVA = 2;

function getConsumableStats(member: APIData): Stats[] {
  const eaten = member.player_data;
  const chocolate = member.events?.easter;
  const larva = member.garden_player_data?.larva_consumed ?? 0;

  return [
    scaleStats({ health: 1, cold_resistance: 1 }, eaten?.reaper_peppers_eaten ?? 0),
    { foraging_fortune: eaten?.bee_saliva_eaten },
    { respiration: eaten?.isopod_husks_eaten },
    { intelligence: member.winter_player_data?.refined_jyrre_uses },
    { bonus_pest_chance: PEST_CHANCE_PER_LARVA * larva },
    { cocoa_beans_fortune: chocolate?.refined_dark_cacao_truffles },
    { cocoa_beans_fortune: chocolate?.shop?.cocoa_fortune_upgrades },
  ];
}

const CROP_EXPORTS: Record<string, PlayerStat> = {
  CARROLYN_EXPORT_CROP_FINE_FLOUR: "wheat_fortune",
  CARROLYN_EXPORT_CROP_EXPORTABLE_CARROTS: "carrot_fortune",
  CARROLYN_EXPORT_CROP_EXPIRED_PUMPKIN: "pumpkin_fortune",
  CARROLYN_EXPORT_CROP_HALF_EATEN_MUSHROOM: "mushroom_fortune",
  CARROLYN_EXPORT_CROP_POTTED_CACTUS: "cactus_fortune",
  CARROLYN_EXPORT_CROP_WARTY: "nether_wart_fortune",
  CARROLYN_EXPORT_CROP_SUPREME_CHOCOLATE_BAR: "cocoa_beans_fortune",
  CARROLYN_EXPORT_CROP_PRICKLY_KISS: "wild_rose_fortune",
};
const FORTUNE_PER_CROP_EXPORT = 12;
const HEALTH_PER_CROP_EXPORT = 5;

function getCropExportStats(member: APIData): Stats[] {
  const completed: string[] = member.leveling?.completed_tasks ?? [];

  return Object.entries(CROP_EXPORTS)
    .filter(([task]) => completed.includes(task))
    .map(([, stat]) => ({ [stat]: FORTUNE_PER_CROP_EXPORT, health: HEALTH_PER_CROP_EXPORT }));
}

const PERSONAL_BESTS: Record<string, { stat: PlayerStat; cropsPerFortune: number }> = {
  WHEAT: { stat: "wheat_fortune", cropsPerFortune: 10_000 },
  CARROT_ITEM: { stat: "carrot_fortune", cropsPerFortune: 30_000 },
  POTATO_ITEM: { stat: "potato_fortune", cropsPerFortune: 30_000 },
  PUMPKIN: { stat: "pumpkin_fortune", cropsPerFortune: 10_000 },
  MELON: { stat: "melon_slice_fortune", cropsPerFortune: 50_000 },
  MUSHROOM_COLLECTION: { stat: "mushroom_fortune", cropsPerFortune: 10_000 },
  CACTUS: { stat: "cactus_fortune", cropsPerFortune: 20_000 },
  SUGAR_CANE: { stat: "sugar_cane_fortune", cropsPerFortune: 20_000 },
  NETHER_STALK: { stat: "nether_wart_fortune", cropsPerFortune: 30_000 },
  "INK_SACK:3": { stat: "cocoa_beans_fortune", cropsPerFortune: 30_000 },
  DOUBLE_PLANT: { stat: "sunflower_fortune", cropsPerFortune: 20_000 },
  MOONFLOWER: { stat: "moonflower_fortune", cropsPerFortune: 20_000 },
  WILD_ROSE: { stat: "wild_rose_fortune", cropsPerFortune: 20_000 },
};
const PERSONAL_BEST_FORTUNE_LIMIT = 100;

function getPersonalBestStats(jacob: APIData | undefined): Stats {
  if (!jacob?.perks?.personal_bests) return {};

  return sumStats(
    Object.entries(PERSONAL_BESTS).map(([crop, { stat, cropsPerFortune }]) => {
      const best = jacob.personal_bests?.[crop] ?? 0;
      return { [stat]: Math.min(best / cropsPerFortune, PERSONAL_BEST_FORTUNE_LIMIT) };
    })
  );
}

const DNA_MILESTONE_MUTATIONS = [1, 10, 15, 20, 30, 40];
const FARMING_FORTUNE_PER_DNA_MILESTONE = 5;

function getAnalyzerStats(member: APIData): Stats {
  const analyzed = member.garden_player_data?.analyzed_greenhouse_crops?.length ?? 0;
  const reached = DNA_MILESTONE_MUTATIONS.filter((mutations) => analyzed >= mutations).length;

  return { farming_fortune: FARMING_FORTUNE_PER_DNA_MILESTONE * reached };
}

const getSkillStats = ({ skills }: SkillsSection) =>
  sumStats(SKILLS.map((skill) => sumLevels(STAT_TABLES.skills[skill], skills[skill].level)));

const SLAYER_LEVELS: Record<(typeof STAT_SLAYERS)[number], Stats[]> = {
  zombie: [
    { health: 2 },
    { health: 2 },
    { health: 3 },
    { health: 3 },
    { health: 4 },
    { health: 4 },
    { health: 5 },
    { health: 5, health_regen: 30 },
    { health: 6 },
  ],
  spider: [
    { crit_damage: 1 },
    { crit_damage: 1 },
    { crit_damage: 1 },
    { crit_damage: 1 },
    { crit_damage: 2 },
    { crit_damage: 2 },
    { crit_damage: 2 },
    { crit_damage: 3, alchemy_wisdom: 5 },
    { crit_damage: 3 },
  ],
  wolf: [
    { speed: 1 },
    { health: 2 },
    { speed: 1 },
    { health: 2 },
    { crit_damage: 1 },
    { health: 3 },
    { crit_damage: 2 },
    { speed: 1 },
    { health: 5 },
  ],
  enderman: [
    { health: 1 },
    { intelligence: 2 },
    { health: 2 },
    { intelligence: 2 },
    { health: 3 },
    { intelligence: 5 },
    { health: 4 },
    { intelligence: 4 },
    { health: 5, tracking: 5 },
  ],
  blaze: [
    { health: 3 },
    { strength: 1 },
    { health: 4 },
    { true_defense: 1 },
    { health: 5 },
    { strength: 2 },
    { health: 6 },
    { true_defense: 2 },
    { health: 7 },
  ],
};

// Each boss tier killed once gives 1 Combat Wisdom, or 2 from tier IV up.
function getSlayerTierWisdom(bosses: Record<SlayerBoss, { kills: number[] }>) {
  let wisdom = 0;

  for (const boss of SLAYER_BOSSES) {
    for (const [tier, count] of bosses[boss].kills.entries()) {
      if (count > 0) wisdom += tier < 3 ? 1 : 2;
    }
  }

  return wisdom;
}

function getSlayerStats(member: APIData): Stats[] {
  const { bosses } = getSlayers(member);

  return [
    ...STAT_SLAYERS.map((boss) => sumLevels(SLAYER_LEVELS[boss], bosses[boss].level.level)),
    { combat_wisdom: getSlayerTierWisdom(bosses) },
  ];
}

const FORTUNE_PER_UPGRADE = 4;
const SWEEP_PER_POWER_LEVEL = 5;

function getShopStats(member: APIData): Stats[] {
  const perks = member.player_data?.perks ?? {};

  // Anita's Extra Farming Fortune upgrade is the API's double_drops.
  const fortuneUpgrades: Stats = {
    farming_fortune: member.jacobs_contest?.perks?.double_drops ?? 0,
    fig_fortune: Number(perks.agatha_fig_fortune ?? 0),
    mangrove_fortune: Number(perks.agatha_mangrove_fortune ?? 0),
    helix_fortune: Number(perks.miria_helix_fortune ?? 0),
  };

  return [
    getEssenceStats(perks),
    scaleStats(fortuneUpgrades, FORTUNE_PER_UPGRADE),
    { sweep: SWEEP_PER_POWER_LEVEL * add(perks.agatha_power, perks.miria_power) },
  ];
}

function getPetScoreMagicFind(score: number) {
  let highest = 0;

  for (const [at, magicFind] of Object.entries(STAT_TABLES.pet_score)) {
    if (score >= Number(at)) highest = Math.max(highest, magicFind);
  }

  return highest;
}

// The wiki scales level I's stats by the level.
function getAttributeStats(member: APIData): Stats[] {
  const stats: Stats[] = [];

  for (const shard of ATTRIBUTE_SHARDS.shards) {
    if (!shard.grants) continue;

    const level = getAttributeLevel(shard, member);

    if (level === 0) continue;

    for (const { stat, value } of shard.grants) {
      stats.push({ [stat]: value * level });
    }
  }

  return stats;
}

// Each value rounds to two places, as lore shows stats.
function toTotals(sources: Stats[]): StatTotal[] {
  const totals: StatTotal[] = [];

  for (const { id: stat } of PLAYER_STATS) {
    const values = sources.map((stats) => roundTo(stats[stat] ?? 0));
    if (values.some((value) => value !== 0)) totals.push({ stat, total: roundTo(add(...values)) });
  }

  return totals;
}

const HOTBAR_SIZE = 9;

export function getStats(profile: APIData, member: APIData, items: ItemsResource): StatsSection {
  const inventory = member.inventory;
  const inventoryItems = inventory?.inv_contents ? decodeInventory(inventory.inv_contents) : [];

  const weapon = inventoryItems
    .slice(0, HOTBAR_SIZE)
    .find((item): item is APIData => item !== null && isWeapon(item));

  const gear = [
    ...getInventoryItems(inventory?.inv_armor),
    ...getInventoryItems(inventory?.equipment_contents),
    ...(weapon ? [weapon] : []),
  ];

  const pets = getPets(member, items);
  const skills = getSkills(profile, member);

  const stats = toTotals([
    STAT_TABLES.base,
    WIKI_BASE,
    getLoreStats(gear),
    ...getAccessoryStats(member, items, inventoryItems),
    getTuningStats(member.accessory_bag_storage?.tuning?.slot_0 ?? {}),
    getPetStats(pets.active) ?? {},
    { magic_find: getPetScoreMagicFind(pets.score) },
    skills ? getSkillStats(skills) : {},
    ...getSlayerStats(member),
    ...getShopStats(member),
    getTreeStats(getHotm(member).nodes, HOTM_LAYOUT),
    getTreeStats(getHotf(member)?.nodes ?? [], HOTF_LAYOUT),
    ...getProgressStats(member),
    ...getConsumableStats(member),
    ...getCropExportStats(member),
    getPersonalBestStats(member.jacobs_contest),
    getAnalyzerStats(member),
    ...getAttributeStats(member),
  ]);

  return {
    stats,
    weapon: weapon && toItemView(weapon).name,
    inDungeon: gear.some((item) => hasDungeonStats(getLore(item))),
    noInventory: !inventory?.inv_contents,
    noSkills: skills === null,
  };
}
