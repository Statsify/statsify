/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import accessories from "./generated/accessories.json" with { type: "json" };
import attributeShards from "./generated/attribute-shards.json" with { type: "json" };
import bestiary from "./generated/bestiary.json" with { type: "json" };
import collections from "./generated/collections.json" with { type: "json" };
import essenceTextures from "./generated/essence-textures.json" with { type: "json" };
import essenceShops from "./generated/essenceshops.json" with { type: "json" };
import garden from "./generated/garden.json" with { type: "json" };
import hoppity from "./generated/hoppity.json" with { type: "json" };
import hotfLayout from "./generated/hotflayout.json" with { type: "json" };
import hotmLayout from "./generated/hotmlayout.json" with { type: "json" };
import itemModels from "./generated/item-models.json" with { type: "json" };
import kuudraKeys from "./generated/kuudra-keys.json" with { type: "json" };
import leveling from "./generated/leveling.json" with { type: "json" };
import petItems from "./generated/pet-items.json" with { type: "json" };
import petNums from "./generated/petnums.json" with { type: "json" };
import petTextures from "./generated/pet-textures.json" with { type: "json" };
import pets from "./generated/pets.json" with { type: "json" };
import powers from "./generated/powers.json" with { type: "json" };
import stats from "./generated/stats.json" with { type: "json" };
import texturePaths from "./generated/textures-1.8.json" with { type: "json" };
import trophyFish from "./generated/trophyfish.json" with { type: "json" };
import { prettify } from "@statsify/util";
import type { PlayerStat, Rarity, Stats } from "#types";
import type { Skill } from "./sections/skills.ts";
import type { TreeLayout } from "./skill-tree.ts";

export const LEVELING = leveling as {
  catacombs: number[];
  fairySouls: number;
  HOTF: number[];
  HOTM: number[];
  levelingCaps: Record<string, number>;
  levelingXp: number[];
  maxLevels: Record<string, number>;
  runecraftingXp: number[];
  slayerToHighestTier: Record<string, number>;
  slayerXp: Record<string, number[]>;
  social: number[];
};

export const PETS = pets as {
  customPetLeveling: Record<
    string,
    {
      petLevels?: number[];
      maxLevel?: number;
      rarityOffset?: Record<string, number>;
    }
  >;
  idToDisplayName: Record<string, string>;
  petLevels: number[];
  petRarityOffset: Record<string, number>;
};

export const getPetName = (type: string) => PETS.idToDisplayName[type] ?? prettify(type);

export const PET_TEXTURES = petTextures as {
  pets: Record<string, Partial<Record<Rarity, string>>>;
  skins: Record<string, string>;
  skinColors: Record<string, string>;
};

export const ESSENCE_TEXTURES: Record<string, string | undefined> = essenceTextures;

// 1.8 pack texture paths by "<id>:<damage>", and by "<id>" for damage 0.
export const TEXTURE_PATHS: Record<string, string | undefined> = texturePaths;

// The item_model of each item a modern client draws unlike its 1.8 material.
export const ITEM_MODELS: Record<string, string | undefined> = itemModels;

export const ACCESSORY_UPGRADES = accessories.upgrades as Record<string, string[]>;

export const IGNORED_ACCESSORIES = new Set<string>(accessories.ignored);

export const HOTM_LAYOUT = hotmLayout as TreeLayout;

export const HOTF_LAYOUT = hotfLayout as TreeLayout;

// Each essence shop's perk ids, with each perk's max level.
export const ESSENCE_SHOPS = essenceShops as Record<string, Record<string, number>>;

// Stats scale from the listed accessoryPower, but the bonus never scales.
export const POWERS = powers as Record<
  string,
  { accessoryPower: number; stats: Stats; bonus: Stats }
>;

export const RABBITS = hoppity as Record<string, string[]>;

export const KUUDRA_KEYS = kuudraKeys as Record<string, string>;

export const TROPHY_FISH = trophyFish as Record<string, string>;

export interface BestiaryFamily {
  name: string;
  // Each level the mob spawns at has its own id.
  ids: string[];
  cap: number;
  bracket: string;
}

export const BESTIARY = bestiary as {
  brackets: Record<string, number[]>;
  pages: { category?: string; name: string; families: BestiaryFamily[] }[];
};

export const COLLECTIONS = collections as {
  id: string;
  items: { id: string; name: string; tiers: number[] }[];
}[];

// An attribute's levels cost its rarity's `levels`, in shards per level.
export const ATTRIBUTE_SHARDS = attributeShards as {
  levels: Record<Rarity, number[]>;
  shards: {
    id: string;
    attribute: string;
    attributeName: string;
    rarity: Rarity;
    grants?: { stat: PlayerStat; value: number }[];
    unconsumable?: boolean;
  }[];
};

// Crop milestones are keyed by the API's crop id, upgrades by level count.
export const GARDEN = garden as {
  gardenExp: number[];
  cropMilestones: Record<string, number[]>;
  plots: number;
  cropUpgrades: number;
  composterUpgrades: Record<string, number>;
};

// Pet score's Magic Find is keyed by the lowest score that gives it.
export const STAT_TABLES = stats as {
  skills: Record<Skill, Stats[]>;
  pet_score: Record<string, number>;
};

// Pet stats are listed at levels 1 and 100, or at `levels` for the dragons.
export const PET_STATS = petNums as Record<
  string,
  Partial<Record<Rarity, { first: Stats; last: Stats; levels?: number[] }>>
>;

// petStats and allPetStats are percents that raise the pet's own stats.
export const PET_ITEMS = petItems as Record<
  string,
  { stats?: Stats; petStats?: Stats; allPetStats?: number }
>;
