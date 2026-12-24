/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { DOWNLOAD_TIMEOUT, fetchMinecraftData } from "./minecraft-data.ts";
import { POTION, SPAWN_EGG } from "../src/legacy-items.ts";
import { readFile, writeFile } from "node:fs/promises";
import { withoutNamespace } from "../src/item-stack.ts";
import { strFromU8, unzipSync } from "fflate";

const BUKKIT_SOURCES =
  "https://hub.spigotmc.org/nexus/content/repositories/snapshots/org/bukkit/bukkit/1.8.8-R0.1-SNAPSHOT/bukkit-1.8.8-R0.1-20160221.082532-43-sources.jar";
const BUKKIT_MATERIALS = "org/bukkit/Material.java";

// The pack check misses renames whose old name now means another block
const RENAMES: Record<string, string | null> = {
  grass: "short_grass",
  sign: "oak_sign",
  stone_slab: "smooth_stone_slab",
  rose_red: "red_dye",
  cactus_green: "green_dye",
  dandelion_yellow: "yellow_dye",
  zombie_pigman_spawn_egg: "zombified_piglin_spawn_egg",
  grass_path: "dirt_path",
  mob_spawn_egg: null,
  monster_spawn_egg: null,
  giant_spawn_egg: null,
};

const LEGACY_OVERRIDES: Record<string, string> = {
  "31:0": "minecraft:dead_bush",
  "355:0": "minecraft:red_bed",
};

// Hypixel numbers the items 1.8 never had from 501, since SkyBlock 0.27.4
const HYPIXEL_ITEMS: Record<string, string> = {
  "501:0": "minecraft:copper_sword",
  "502:0": "minecraft:copper_shovel",
  "503:0": "minecraft:copper_pickaxe",
  "504:0": "minecraft:copper_axe",
  "505:0": "minecraft:copper_hoe",
  "506:0": "minecraft:copper_helmet",
  "507:0": "minecraft:copper_chestplate",
  "508:0": "minecraft:copper_leggings",
  "509:0": "minecraft:copper_boots",
  "510:0": "minecraft:netherite_sword",
  "511:0": "minecraft:netherite_shovel",
  "512:0": "minecraft:netherite_pickaxe",
  "513:0": "minecraft:netherite_axe",
  "514:0": "minecraft:netherite_hoe",
  "515:0": "minecraft:netherite_helmet",
  "516:0": "minecraft:netherite_chestplate",
  "517:0": "minecraft:netherite_leggings",
  "518:0": "minecraft:netherite_boots",
};

interface LegacyItem {
  id: number;
  name: string;
  variations?: { metadata: number }[];
}

interface LegacyEntity {
  id: number;
  displayName: string;
  type: string;
}

const AIR = 0;

const toSnakeCase = (name: string) =>
  name
    .replaceAll(/([a-z])([A-Z])/g, "$1_$2")
    .replaceAll(" ", "_")
    .toLowerCase();

const [path] = process.argv.slice(2);
if (!path) throw new Error("Pass the path to a 26.3 client jar or vanilla pack zip");

const names = { items: new Set<string>(), effects: new Set<string>() };

unzipSync(await readFile(path), {
  filter: ({ name }) => {
    const item = /^assets\/minecraft\/items\/(.+)\.json$/.exec(name);

    if (item) names.items.add(item[1]);

    const effect = /^assets\/minecraft\/textures\/mob_effect\/(.+)\.png$/.exec(name);

    if (effect) names.effects.add(effect[1]);

    return false;
  },
});

if (names.items.size === 0) throw new Error(`${path} has no assets/minecraft/items folder`);

const [legacy, items, blocks, entities, effects] = await Promise.all([
  fetchMinecraftData<{ items: Record<string, string | null> }>("common/legacy.json"),
  fetchMinecraftData<LegacyItem[]>("1.8/items.json"),
  fetchMinecraftData<LegacyItem[]>("1.8/blocks.json"),
  fetchMinecraftData<LegacyEntity[]>("1.8/entities.json"),
  fetchMinecraftData<{ id: number; name: string }[]>("1.8/effects.json"),
]);

const missing: string[] = [];

const getModernName = (key: string, name: string) => {
  const renamed = name in RENAMES ? RENAMES[name] : name;

  if (renamed === null) return;
  if (names.items.has(renamed)) return renamed;
  missing.push(`${key} ${name}`);

  return undefined;
};

const output: {
  items: Record<string, string>;
  effects: Record<string, string>;
  materials: Record<string, number>;
} = { items: {}, effects: {}, materials: {} };

const mobs = new Map(
  entities.filter((entity) => entity.type === "mob").map((entity) => [entity.id, entity])
);

// The legacy table also has later versions' Damage values
const legacyDamages = new Map<number, Set<number>>();
for (const { id, variations = [] } of [...items, ...blocks]) {
  legacyDamages.set(
    id,
    new Set([...(legacyDamages.get(id) ?? []), 0, ...variations.map(({ metadata }) => metadata)])
  );
}

const variants = Map.groupBy(
  Object.entries({ ...legacy.items, ...LEGACY_OVERRIDES, ...HYPIXEL_ITEMS })
    .map(([key, name]) => {
      const [id, damage] = key.split(":").map(Number);
      return { id, damage, name };
    })
    .filter(({ id, damage }) => legacyDamages.get(id)?.has(damage) ?? true),
  ({ id }) => id
);

for (const [id, entries] of variants) {
  if (id === AIR || id === POTION || id === SPAWN_EGG) continue;

  for (const { damage, name } of entries) {
    if (!name) continue;

    // getLegacyItem finds a worn tool by its bare id
    const key = entries.length === 1 ? `${id}` : `${id}:${damage}`;
    const modern = getModernName(key, withoutNamespace(name));

    if (modern) output.items[key] = modern;
  }
}

const eggs = items.find(({ id }) => id === SPAWN_EGG)?.variations ?? [];

for (const { metadata } of eggs) {
  const mob = mobs.get(metadata);

  if (!mob) continue;

  const key = `${SPAWN_EGG}:${metadata}`;
  const name = getModernName(key, `${toSnakeCase(mob.displayName)}_spawn_egg`);

  if (name) output.items[key] = name;
}

for (const effect of effects) {
  const name = toSnakeCase(effect.name);
  if (names.effects.has(name)) output.effects[effect.id] = name;
  else missing.push(`effect ${effect.id} ${name}`);
}

const sources = await fetch(BUKKIT_SOURCES, {
  signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT),
});
if (!sources.ok) throw new Error(`Bukkit's sources: ${sources.status}`);

const { [BUKKIT_MATERIALS]: materials } = unzipSync(new Uint8Array(await sources.arrayBuffer()), {
  filter: ({ name }) => name === BUKKIT_MATERIALS,
});
if (!materials) throw new Error(`Bukkit's sources have no ${BUKKIT_MATERIALS}`);

const drawn = new Set([
  POTION,
  ...Object.keys(output.items).map((key) => Number(key.split(":")[0])),
]);

// Entries look like GOLD_CHESTPLATE(315, 1, 112)
for (const [, name, id] of strFromU8(materials).matchAll(/^\s+([A-Z0-9_]+)\((\d+)/gm)) {
  if (drawn.has(Number(id))) output.materials[name] = Number(id);
}

for (const [key, name] of Object.entries(HYPIXEL_ITEMS)) {
  const material = withoutNamespace(name).replace("shovel", "spade").toUpperCase();
  output.materials[material] = Number(key.split(":")[0]);
}

if (missing.length > 0) {
  throw new Error(`Not in ${path}, add them to RENAMES:\n${missing.join("\n")}`);
}

await writeFile(
  new URL("../data/minecraft-data.json", import.meta.url),
  `${JSON.stringify(output, null, 2)}\n`
);

console.log(
  `${Object.keys(output.items).length} items, ${Object.keys(output.effects).length} effects, ${Object.keys(output.materials).length} Bukkit materials`
);
