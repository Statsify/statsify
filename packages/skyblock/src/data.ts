/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import accessories from "./generated/accessories.json" with { type: "json" };
import bestiary from "./generated/bestiary.json" with { type: "json" };
import essenceTextures from "./generated/essence-textures.json" with { type: "json" };
import essenceShops from "./generated/essenceshops.json" with { type: "json" };
import garden from "./generated/garden.json" with { type: "json" };
import hoppity from "./generated/hoppity.json" with { type: "json" };
import hotfLayout from "./generated/hotflayout.json" with { type: "json" };
import hotmLayout from "./generated/hotmlayout.json" with { type: "json" };
import kuudraKeys from "./generated/kuudra-keys.json" with { type: "json" };
import leveling from "./generated/leveling.json" with { type: "json" };
import petTextures from "./generated/pet-textures.json" with { type: "json" };
import pets from "./generated/pets.json" with { type: "json" };
import powers from "./generated/powers.json" with { type: "json" };
import textures from "./generated/textures-1.8.json" with { type: "json" };
import trophyFish from "./generated/trophyfish.json" with { type: "json" };
import { prettify } from "@statsify/util";
import type { Rarity, Stats } from "#types";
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

export const MATERIAL_IDS: Record<string, number | undefined> = textures.materials;

// 1.8 pack texture paths by "<id>:<damage>", and by "<id>" for damage 0.
export const TEXTURE_PATHS: Record<string, string | undefined> = textures.textures;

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

// Crop milestones are keyed by the API's crop id, upgrades by level count.
export const GARDEN = garden as {
  gardenExp: number[];
  cropMilestones: Record<string, number[]>;
  plots: number;
  cropUpgrades: number;
  composterUpgrades: Record<string, number>;
};
