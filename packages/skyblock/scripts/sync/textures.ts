/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { existsSync } from "node:fs";
import type { APIData } from "@statsify/util";

export const MINECRAFT_DATA = "PrismarineJS/minecraft-data";
// This is minecraft-data 3.117.0.
export const MINECRAFT_DATA_SHA = "15411f050f040e4c5df09352a75a9912ad8c3eeb";
const PACK = new URL(
  "../../../../assets/public/minecraft-textures/default/assets/minecraft/textures/",
  import.meta.url
);

const COLORS = [
  "white",
  "orange",
  "magenta",
  "light_blue",
  "yellow",
  "lime",
  "pink",
  "gray",
  "silver",
  "cyan",
  "purple",
  "blue",
  "brown",
  "green",
  "red",
  "black",
] as const;
const WOODS = ["oak", "spruce", "birch", "jungle", "acacia", "big_oak"] as const;
const blockPaths = (names: Iterable<string>, prefix = "") =>
  Array.from(names, (name) => `blocks/${prefix}${name}`);

// Icons that aren't items/<name> or blocks/<name>, a list indexed by Damage.
const TEXTURES: Record<string, string | string[]> = {
  stone: blockPaths([
    "stone",
    "stone_granite",
    "stone_granite_smooth",
    "stone_diorite",
    "stone_diorite_smooth",
    "stone_andesite",
    "stone_andesite_smooth",
  ]),
  grass: "blocks/grass_side",
  dirt: blockPaths(["dirt", "coarse_dirt", "dirt_podzol_side"]),
  planks: blockPaths(WOODS, "planks_"),
  sapling: blockPaths(["oak", "spruce", "birch", "jungle", "acacia", "roofed_oak"], "sapling_"),
  sand: blockPaths(["sand", "red_sand"]),
  log: blockPaths(WOODS, "log_"),
  leaves: blockPaths(WOODS.slice(0, 4), "leaves_"),
  sponge: blockPaths(["sponge", "sponge_wet"]),
  dispenser: "blocks/dispenser_front_horizontal",
  sandstone: blockPaths(["normal", "carved", "smooth"], "sandstone_"),
  golden_rail: "blocks/rail_golden",
  detector_rail: "blocks/rail_detector",
  sticky_piston: "blocks/piston_top_sticky",
  tallgrass: blockPaths(["deadbush", "tallgrass", "fern"]),
  piston: "blocks/piston_top_normal",
  wool: blockPaths(COLORS, "wool_colored_"),
  yellow_flower: "blocks/flower_dandelion",
  red_flower: blockPaths(
    [
      "rose",
      "blue_orchid",
      "allium",
      "houstonia",
      "tulip_red",
      "tulip_orange",
      "tulip_white",
      "tulip_pink",
      "oxeye_daisy",
    ],
    "flower_"
  ),
  brown_mushroom: "blocks/mushroom_brown",
  red_mushroom: "blocks/mushroom_red",
  stone_slab: blockPaths([
    "stone_slab_side",
    "sandstone_normal",
    "planks_oak",
    "cobblestone",
    "brick",
    "stonebrick",
    "nether_brick",
    "quartz_block_side",
  ]),
  brick_block: "blocks/brick",
  tnt: "blocks/tnt_side",
  mossy_cobblestone: "blocks/cobblestone_mossy",
  torch: "blocks/torch_on",
  mob_spawner: "blocks/spawner",
  oak_stairs: "blocks/planks_oak",
  chest: "entity/chest/normal",
  crafting_table: "blocks/crafting_table_front",
  farmland: "blocks/farmland_dry",
  furnace: "blocks/furnace_front_off",
  rail: "blocks/rail_normal",
  stone_stairs: "blocks/cobblestone",
  lever: "blocks/lever",
  stone_pressure_plate: "blocks/stone",
  wooden_pressure_plate: "blocks/planks_oak",
  redstone_torch: "blocks/redstone_torch_on",
  stone_button: "blocks/stone",
  snow_layer: "blocks/snow",
  cactus: "blocks/cactus_side",
  jukebox: "blocks/jukebox_side",
  fence: "blocks/planks_oak",
  pumpkin: "blocks/pumpkin_face_off",
  lit_pumpkin: "blocks/pumpkin_face_on",
  stained_glass: blockPaths(COLORS, "glass_"),
  monster_egg: blockPaths([
    "stone",
    "cobblestone",
    "stonebrick",
    "stonebrick_mossy",
    "stonebrick_cracked",
    "stonebrick_carved",
  ]),
  stonebrick: blockPaths(["", "_mossy", "_cracked", "_carved"], "stonebrick"),
  brown_mushroom_block: "blocks/mushroom_block_skin_brown",
  red_mushroom_block: "blocks/mushroom_block_skin_red",
  glass_pane: "blocks/glass",
  melon_block: "blocks/melon_side",
  fence_gate: "blocks/planks_oak",
  brick_stairs: "blocks/brick",
  stone_brick_stairs: "blocks/stonebrick",
  mycelium: "blocks/mycelium_side",
  nether_brick: "blocks/nether_brick",
  nether_brick_fence: "blocks/nether_brick",
  nether_brick_stairs: "blocks/nether_brick",
  enchanting_table: "blocks/enchanting_table_side",
  end_portal_frame: "blocks/endframe_side",
  redstone_lamp: "blocks/redstone_lamp_off",
  wooden_slab: blockPaths(WOODS, "planks_"),
  sandstone_stairs: "blocks/sandstone_normal",
  ender_chest: "entity/chest/ender",
  spruce_stairs: "blocks/planks_spruce",
  birch_stairs: "blocks/planks_birch",
  jungle_stairs: "blocks/planks_jungle",
  cobblestone_wall: blockPaths(["cobblestone", "cobblestone_mossy"]),
  wooden_button: "blocks/planks_oak",
  anvil: blockPaths(["0", "1", "2"], "anvil_top_damaged_"),
  trapped_chest: "entity/chest/trapped",
  light_weighted_pressure_plate: "blocks/gold_block",
  heavy_weighted_pressure_plate: "blocks/iron_block",
  daylight_detector: "blocks/daylight_detector_top",
  quartz_block: blockPaths(["side", "chiseled", "lines"], "quartz_block_"),
  quartz_stairs: "blocks/quartz_block_side",
  activator_rail: "blocks/rail_activator",
  dropper: "blocks/dropper_front_horizontal",
  stained_hardened_clay: blockPaths(COLORS, "hardened_clay_stained_"),
  stained_glass_pane: blockPaths(COLORS, "glass_"),
  leaves2: blockPaths(["acacia", "big_oak"], "leaves_"),
  log2: blockPaths(["acacia", "big_oak"], "log_"),
  acacia_stairs: "blocks/planks_acacia",
  dark_oak_stairs: "blocks/planks_big_oak",
  prismarine: blockPaths(["rough", "bricks", "dark"], "prismarine_"),
  hay_block: "blocks/hay_block_side",
  carpet: blockPaths(COLORS, "wool_colored_"),
  packed_ice: "blocks/ice_packed",
  double_plant: blockPaths(
    ["sunflower_front", "syringa_top", "grass_top", "fern_top", "rose_top", "paeonia_top"],
    "double_plant_"
  ),
  red_sandstone: blockPaths(["normal", "carved", "smooth"], "red_sandstone_"),
  red_sandstone_stairs: "blocks/red_sandstone_normal",
  stone_slab2: "blocks/red_sandstone_normal",
  spruce_fence_gate: "blocks/planks_spruce",
  birch_fence_gate: "blocks/planks_birch",
  jungle_fence_gate: "blocks/planks_jungle",
  dark_oak_fence_gate: "blocks/planks_big_oak",
  acacia_fence_gate: "blocks/planks_acacia",
  spruce_fence: "blocks/planks_spruce",
  birch_fence: "blocks/planks_birch",
  jungle_fence: "blocks/planks_jungle",
  dark_oak_fence: "blocks/planks_big_oak",
  acacia_fence: "blocks/planks_acacia",
  wooden_sword: "items/wood_sword",
  wooden_shovel: "items/wood_shovel",
  wooden_pickaxe: "items/wood_pickaxe",
  wooden_axe: "items/wood_axe",
  wooden_hoe: "items/wood_hoe",
  golden_sword: "items/gold_sword",
  golden_shovel: "items/gold_shovel",
  golden_pickaxe: "items/gold_pickaxe",
  golden_axe: "items/gold_axe",
  golden_hoe: "items/gold_hoe",
  wheat_seeds: "items/seeds_wheat",
  golden_helmet: "items/gold_helmet",
  golden_chestplate: "items/gold_chestplate",
  golden_leggings: "items/gold_leggings",
  golden_boots: "items/gold_boots",
  porkchop: "items/porkchop_raw",
  cooked_porkchop: "items/porkchop_cooked",
  golden_apple: "items/apple_golden",
  wooden_door: "items/door_wood",
  bucket: "items/bucket_empty",
  water_bucket: "items/bucket_water",
  lava_bucket: "items/bucket_lava",
  minecart: "items/minecart_normal",
  iron_door: "items/door_iron",
  redstone: "items/redstone_dust",
  reeds: "items/sugar_cane",
  milk_bucket: "items/bucket_milk",
  book: "items/book_normal",
  slime_ball: "items/slimeball",
  chest_minecart: "items/minecart_chest",
  furnace_minecart: "items/minecart_furnace",
  compass: "items/compass_00",
  fishing_rod: "items/fishing_rod_uncast",
  clock: "items/clock_00",
  fish: [
    "items/fish_cod_raw",
    "items/fish_salmon_raw",
    "items/tropical_fish",
    "items/fish_pufferfish_raw",
  ],
  cooked_fish: ["items/fish_cod_cooked", "items/fish_salmon_cooked"],
  // The pack has 1.14's red and yellow dye in place of 1.8's dye powders.
  dye: COLORS.toReversed().map((color) =>
    color === "red" || color === "yellow" ? `items/${color}_dye` : `items/dye_powder_${color}`
  ),
  melon: "items/melon_slice",
  pumpkin_seeds: "items/seeds_pumpkin",
  melon_seeds: "items/seeds_melon",
  beef: "items/beef_raw",
  cooked_beef: "items/beef_cooked",
  chicken: "items/chicken_raw",
  cooked_chicken: "items/chicken_cooked",
  potion: "items/potion_bottle_drinkable",
  glass_bottle: "items/potion_bottle_empty",
  fermented_spider_eye: "items/spider_eye_fermented",
  speckled_melon: "items/melon_speckled",
  fire_charge: "items/fireball",
  baked_potato: "items/potato_baked",
  poisonous_potato: "items/potato_poisonous",
  map: "items/map_empty",
  golden_carrot: "items/carrot_golden",
  coal: ["items/coal", "items/charcoal"],
  skull: [
    "entity/skeleton/skeleton",
    "entity/skeleton/wither_skeleton",
    "entity/zombie/zombie",
    "entity/steve",
    "entity/creeper/creeper",
  ],
  firework_charge: "items/fireworks_charge",
  enchanted_book: "items/book_enchanted",
  netherbrick: "items/nether_brick",
  tnt_minecart: "items/minecart_tnt",
  hopper_minecart: "items/minecart_hopper",
  rabbit: "items/rabbit_raw",
  cooked_rabbit: "items/rabbit_cooked",
  armor_stand: "items/wooden_armorstand",
  golden_horse_armor: "items/gold_horse_armor",
  command_block_minecart: "items/minecart_command_block",
  mutton: "items/mutton_raw",
  cooked_mutton: "items/mutton_cooked",
  banner: "entity/banner_base",
  spruce_door: "items/door_spruce",
  birch_door: "items/door_birch",
  jungle_door: "items/door_jungle",
  acacia_door: "items/door_acacia",
  dark_oak_door: "items/door_dark_oak",
};

const inPack = (path: string) => existsSync(new URL(`${path}.png`, PACK));

const texturePath = (name: string, damage: number) => {
  const rule = TEXTURES[name];
  const path = Array.isArray(rule)
    ? rule[damage]
    : (rule ?? [`items/${name}`, `blocks/${name}`].find(inPack));

  return path && inPack(path) ? path : undefined;
};

export function readTextures(items: APIData[]) {
  const textures: Record<string, string> = {};
  const unmapped: string[] = [];

  for (const { id, name, variations } of items) {
    for (const damage of variations?.map(({ metadata }: APIData) => metadata) ?? [0]) {
      const path = texturePath(name, damage);

      if (!path) {
        unmapped.push(`${name}:${damage}`);
        continue;
      }

      if (variations) textures[`${id}:${damage}`] = path;
      if (damage === 0) textures[id] = path;
    }
  }

  console.log(`no texture in the 1.8 pack: ${unmapped.join(" ")}`);

  return textures;
}
