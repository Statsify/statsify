/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { ArmorPieceInput, WarlordsTeam } from "@statsify/contract";
import type { WARLORDS_CLASSES } from "@statsify/schemas";
import type { SceneMount } from "@statsify/skin-renderer";
import { SUIT_DYES, lookup } from "./kart-cosmetics.ts";

const WARLORDS_HELMETS = {
  mage: [
    { blue: "item/lime_carpet", red: "item/light_blue_carpet" },
    { blue: "item/orange_carpet", red: "item/magenta_carpet" },
    { blue: "item/purple_carpet", red: "item/pink_carpet" },
    { blue: "item/dark_oak_sapling", red: "item/orange_tulip" },
  ],
  warrior: [
    { blue: "item/blue_carpet", red: "item/black_carpet" },
    { blue: "item/cyan_carpet", red: "item/brown_carpet" },
    { blue: "item/green_carpet", red: "item/gray_carpet" },
    { blue: "item/wooden_pressure_plate", red: "item/stone_pressure_plate" },
  ],
  paladin: [
    { blue: "item/silver_carpet", red: "item/red_carpet" },
    { blue: "item/yellow_carpet", red: "item/white_carpet" },
    { blue: "item/acacia_stairs", red: "item/acacia_slab" },
    { blue: "item/white_tulip", red: "item/dead_bush" },
  ],
  shaman: [
    { blue: "item/allium", red: "item/acacia_sapling" },
    { blue: "item/cactus", red: "item/birch_sapling" },
    { blue: "item/dandelion", red: "item/oxeye_daisy" },
    { blue: "item/spruce_sapling", red: "item/oak_sapling" },
  ],
} satisfies Record<(typeof WARLORDS_CLASSES)[number], Record<WarlordsTeam, string>[]>;

const WARLORDS_WEAPONS = {
  WOOD_AXE: "item/wooden_axe",
  STONE_AXE: "item/stone_axe",
  IRON_AXE: "item/iron_axe",
  GOLD_AXE: "item/golden_axe",
  DIAMOND_AXE: "item/diamond_axe",
  WOOD_HOE: "item/wooden_hoe",
  STONE_HOE: "item/stone_hoe",
  IRON_HOE: "item/iron_hoe",
  GOLD_HOE: "item/golden_hoe",
  DIAMOND_HOE: "item/diamond_hoe",
  WOOD_PICKAXE: "item/wooden_pickaxe",
  STONE_PICKAXE: "item/stone_pickaxe",
  IRON_PICKAXE: "item/iron_pickaxe",
  GOLD_PICKAXE: "item/golden_pickaxe",
  DIAMOND_PICKAXE: "item/diamond_pickaxe",
  WOOD_SPADE: "item/wooden_shovel",
  STONE_SPADE: "item/stone_shovel",
  IRON_SPADE: "item/iron_shovel",
  GOLD_SPADE: "item/golden_shovel",
  DIAMOND_SPADE: "item/diamond_shovel",
  APPLE: "item/apple",
  BAKED_POTATO: "item/baked_potato",
  RAW_BEEF: "item/beef",
  BREAD: "item/bread",
  RAW_CHICKEN: "item/chicken",
  CLOWNFISH: "item/clownfish",
  COD: "item/cod",
  COOKED_BEEF: "item/cooked_beef",
  COOKED_CHICKEN: "item/cooked_chicken",
  COOKED_COD: "item/cooked_cod",
  COOKED_MUTTON: "item/cooked_mutton",
  COOKED_PORKCHOP: "item/cooked_porkchop",
  COOKED_RABBIT: "item/cooked_rabbit",
  COOKED_SALMON: "item/cooked_salmon",
  GOLDEN_CARROT: "item/golden_carrot",
  MELON: "item/melon",
  MUSHROOM_SOUP: "item/mushroom_stew",
  MUTTON: "item/mutton",
  POISONOUS_POTATO: "item/poisonous_potato",
  PORK: "item/porkchop",
  POTATO: "item/potato",
  PUFFERFISH: "item/pufferfish",
  PUMPKIN_PIE: "item/pumpkin_pie",
  RABBIT_STEW: "item/rabbit_stew",
  ROTTEN_FLESH: "item/rotten_flesh",
  SALMON: "item/salmon",
  STRING: "item/string",
} as const;

// The pack repaints these vanilla materials as each team's upper armor tiers
const WARLORDS_ARMOR = [
  {
    blue: { material: "leather", color: SUIT_DYES.BLUE },
    red: { material: "leather", color: SUIT_DYES.RED },
  },
  { blue: { material: "iron" }, red: { material: "chainmail" } },
  { blue: { material: "gold" }, red: { material: "diamond" } },
] satisfies Record<WarlordsTeam, ArmorPieceInput>[];

export interface WarlordsMount extends Pick<SceneMount, "entity"> {
  // Layers under textures/entity/horse, in the order the game draws them
  textures: string[];
}

// Unconfirmed: each mount's look is guessed from its menu icon, name and lore
const WARLORDS_MOUNTS = {
  noble_steed: { entity: "horse", textures: ["horse_brown"] },
  undying_mare: { entity: "horse", textures: ["horse_skeleton"] },
  corpse_mare: { entity: "horse", textures: ["horse_zombie"] },
  war_horse: {
    entity: "horse",
    textures: ["horse_white", "armor/horse_armor_diamond"],
  },
  battle_beast: {
    entity: "horse",
    textures: ["horse_darkbrown", "armor/horse_armor_iron"],
  },
  raging_stallion: {
    entity: "horse",
    textures: ["horse_black", "armor/horse_armor_gold"],
  },
  molly_the_donkey: { entity: "donkey", textures: ["donkey"] },
} satisfies Record<string, WarlordsMount>;

export const getWarlordsWeaponModel = (weapon: string) =>
  lookup(WARLORDS_WEAPONS, weapon, `Unknown weapon ${weapon}`);

export const getWarlordsMount = (mount: string): WarlordsMount =>
  lookup(WARLORDS_MOUNTS, mount, `Unknown mount ${mount}`);

export const getWarlordsHelmetModel = (
  playerClass: (typeof WARLORDS_CLASSES)[number],
  selection: number,
  team: WarlordsTeam
) => WARLORDS_HELMETS[playerClass][selection][team];

export const getWarlordsArmor = (selection: number, team: WarlordsTeam): ArmorPieceInput =>
  WARLORDS_ARMOR[selection][team];
