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

// Hypixel's kit layouts name items by Bukkit's 1.8 Material enum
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

// Ids the legacy table skips or names by a later version
const LEGACY_ITEMS: Record<string, string> = {
  "31:0": "minecraft:dead_bush",
  "355:0": "minecraft:red_bed",
  // Hypixel numbers the items 1.8 never had from 501, since SkyBlock 0.27.4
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

interface ModernItem {
  name: string;
  maxDurability?: number;
}

const snakeCase = (name: string) =>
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

const [legacy, items, blocks, entities, effects, modernItems] = await Promise.all([
  fetchMinecraftData<{ items: Record<string, string | null> }>("common/legacy.json"),
  fetchMinecraftData<LegacyItem[]>("1.8/items.json"),
  fetchMinecraftData<LegacyItem[]>("1.8/blocks.json"),
  fetchMinecraftData<LegacyEntity[]>("1.8/entities.json"),
  fetchMinecraftData<{ id: number; name: string }[]>("1.8/effects.json"),
  fetchMinecraftData<ModernItem[]>("26.1/items.json"),
]);

const missing: string[] = [];

const modernName = (key: string, name: string) => {
  const renamed = name in RENAMES ? RENAMES[name] : name;
  if (renamed === null) return;
  if (names.items.has(renamed)) return renamed;
  missing.push(`${key} ${name}`);
  return undefined;
};

const output = {
  items: {} as Record<string, string>,
  durability: {} as Record<string, number>,
  effects: {} as Record<string, string>,
  materials: {} as Record<string, number>,
};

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

// getLegacyItem finds a worn tool by its bare id
const variants = Map.groupBy(
  Object.entries({ ...legacy.items, ...LEGACY_ITEMS })
    .map(([key, name]) => {
      const [id, damage] = key.split(":").map(Number);
      return { id, damage, name };
    })
    .filter(({ id, damage }) => legacyDamages.get(id)?.has(damage) ?? true),
  ({ id }) => id
);

for (const [id, entries] of variants) {
  if (id === 0) continue;

  // getLegacyItem reads a potion's effects from its Damage
  if (id === POTION) continue;

  // The table's only egg, 383:0, is an untyped egg 26.3 has no item for
  if (id === SPAWN_EGG) continue;

  for (const { damage, name } of entries) {
    if (!name) continue;

    const key = entries.length === 1 ? `${id}` : `${id}:${damage}`;
    const modern = modernName(key, withoutNamespace(name));
    if (modern) output.items[key] = modern;
  }
}

// A spawn egg's Damage is its mob's entity id
const eggs = items.find(({ id }) => id === SPAWN_EGG)?.variations ?? [];

for (const { metadata } of eggs) {
  const mob = mobs.get(metadata);
  if (!mob) continue;

  const key = `${SPAWN_EGG}:${metadata}`;
  const name = modernName(key, `${snakeCase(mob.displayName)}_spawn_egg`);
  if (name) output.items[key] = name;
}

const mapped = new Set(Object.values(output.items));

for (const item of modernItems) {
  if (item.maxDurability !== undefined && item.maxDurability > 0 && mapped.has(item.name)) {
    output.durability[item.name] = item.maxDurability;
  }
}

for (const effect of effects) {
  const name = snakeCase(effect.name);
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

// Entries look like GOLD_CHESTPLATE(315, 1, 112)
const drawn = new Set([
  POTION,
  ...Object.keys(output.items).map((key) => Number(key.split(":")[0])),
]);

for (const [, name, id] of strFromU8(materials).matchAll(/^\s+([A-Z0-9_]+)\((\d+)/gm)) {
  if (drawn.has(Number(id))) output.materials[name] = Number(id);
}

if (missing.length > 0) {
  throw new Error(`Not in ${path}, add them to RENAMES:\n${missing.join("\n")}`);
}

await writeFile(
  new URL("../data/minecraft-data.json", import.meta.url),
  `${JSON.stringify(output, null, 2)}\n`
);

console.log(
  `${Object.keys(output.items).length} items, ${Object.keys(output.durability).length} with durability, ${Object.keys(output.effects).length} effects, ${Object.keys(output.materials).length} Bukkit materials`
);
