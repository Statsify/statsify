/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import minecraftBlocks from "minecraft-data/minecraft-data/data/pc/1.8/blocks.json" with { type: "json" };
import minecraftItems from "minecraft-data/minecraft-data/data/pc/1.8/items.json" with { type: "json" };
import { readTextures } from "./sync/textures.ts";
import {
  readAttributeShards,
  readBestiary,
  readEssenceShops,
  readGarden,
  readHoppity,
  readKuudraKeys,
  readPetItems,
  readPetnums,
  readPowers,
  readTreeLayout,
  readTrophyNames,
  skullHash,
} from "./sync/neu.ts";
import { readStats } from "./sync/stats.ts";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PET_SKIN_PREFIX, RARITIES } from "#types";
import { getBestiaryBoards, getCollectionBoards } from "../src/sections/member-stats.ts";
import { prettify, removeFormatting, type APIData } from "@statsify/util";
import { tmpdir } from "node:os";
import { toLevelCosts } from "#leveling";

const REPO = "NotEnoughUpdates/NotEnoughUpdates-REPO";
const HYPIXEL_SKILLS = "https://api.hypixel.net/v2/resources/skyblock/skills";
const HYPIXEL_COLLECTIONS = "https://api.hypixel.net/v2/resources/skyblock/collections";
const SYNC_TIMEOUT = 60_000;

const sha = process.argv[2] ?? "";
if (!/^[\da-f]{40}$/.test(sha)) {
  throw new Error("usage: node scripts/sync-data.ts <full commit sha>");
}

const out = new URL("../src/generated/", import.meta.url);
const boardsFile = new URL("../../schemas/src/skyblock/boards.json", import.meta.url);
const dir = await mkdtemp(join(tmpdir(), "neu-repo-"));

async function fetchOk(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(SYNC_TIMEOUT) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

const fetchJson = async (url: string) => (await fetchOk(url)).json();

const readJson = async (path: string): Promise<APIData> =>
  JSON.parse(await readFile(join(dir, path), "utf8"));

const sortKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value === null || typeof value !== "object") return value;

  return Object.fromEntries(
    Object.entries(value)
      .toSorted(([a], [b]) => a.localeCompare(b))
      .map(([key, child]) => [key, sortKeys(child)])
  );
};

const toBoardEntries = (list: { key: string; name: string }[]) =>
  list.map(({ key, name }) => [key, name]);

function checkBoards(kind: string, old: string[][], next: string[][]) {
  const keys = next.map(([key]) => key);
  const shared = [...new Set(keys.filter((key, index) => keys.indexOf(key) !== index))];

  if (shared.length > 0) {
    throw new Error(`${kind} boards share keys: ${shared.join(", ")}`);
  }

  const removed = old.map(([key]) => key).filter((key) => !keys.includes(key));

  if (removed.length > 0 && process.env.ALLOW_REMOVED_BOARDS !== "1") {
    throw new Error(
      `${kind} boards removed: ${removed.join(", ")}. Rerun with ALLOW_REMOVED_BOARDS=1 to drop them anyway.`
    );
  }
}

async function readLeveling(skills: APIData) {
  const xpTable = (skill: string) =>
    toLevelCosts(skills[skill].levels.map(({ totalExpRequired }: APIData) => totalExpRequired));

  const leveling = await readJson("constants/leveling.json");
  const fairySouls = await readJson("constants/fairy_souls.json");
  const slayerXp = leveling.slayer_xp;

  return {
    catacombs: leveling.catacombs,
    fairySouls: fairySouls["Max Souls"],
    HOTF: leveling.HOTF,
    HOTM: leveling.HOTM,
    levelingCaps: leveling.leveling_caps,
    levelingXp: xpTable("COMBAT"),
    maxLevels: Object.fromEntries(
      Object.entries<APIData>(skills).map(([id, { maxLevel }]) => [id.toLowerCase(), maxLevel])
    ),
    runecraftingXp: xpTable("RUNECRAFTING"),
    // NEU copies Revenant's 15 XP for Tarantula level 2, but the game asks 25.
    slayerXp: { ...slayerXp, spider: slayerXp.spider.with(1, 25) },
    slayerToHighestTier: leveling.slayer_to_highest_tier,
    social: xpTable("SOCIAL"),
  };
}

const readCollection = ([id, { name, tiers }]: [string, APIData]) => ({
  id,
  name,
  tiers: tiers.map(({ amountRequired }: APIData) => amountRequired),
});

const readCollections = (categories: APIData) =>
  Object.entries<APIData>(categories).map(([id, { items }]) => ({
    id,
    items: Object.entries<APIData>(items).map(readCollection),
  }));

async function readPets(items: APIData[]) {
  const names: Record<string, string> = {};

  for (const { internalname, nbttag, displayname } of items) {
    const type = nbttag.includes("petInfo") && /^(.+);\d$/.exec(internalname)?.[1];

    if (!type) continue;

    const name = removeFormatting(displayname).replace(/^\[Lvl [^\]]+\] /, "");

    // Keep only the names prettify gets wrong, like Montezuma's.
    if (name !== prettify(type)) names[type] ??= name;
  }

  const pets = await readJson("constants/pets.json");
  const offsets = pets.pet_rarity_offset;

  return {
    customPetLeveling: Object.fromEntries(
      Object.entries<APIData>(pets.custom_pet_leveling).map(
        ([type, { pet_levels, max_level, rarity_offset }]) => [
          type,
          { petLevels: pet_levels, maxLevel: max_level, rarityOffset: rarity_offset },
        ]
      )
    ),
    idToDisplayName: { ...names, ...pets.id_to_display_name },
    petLevels: pets.pet_levels,
    // NEU levels SPECIAL pets on Epic's table, but the game uses Legendary's.
    petRarityOffset: { ...offsets, SPECIAL: offsets.LEGENDARY },
  };
}

function readPetTextures(items: APIData[]) {
  const pets: Record<string, Record<string, string>> = {};
  const skins: Record<string, string> = {};
  const skinColors: Record<string, string> = {};

  for (const { internalname, nbttag, displayname } of items) {
    // A pet's internal name is "<TYPE>;<index in RARITIES>".
    const pet = nbttag.includes("petInfo") ? /^(.+);(\d)$/.exec(internalname) : null;
    const hash = pet && skullHash(nbttag);

    if (pet && hash) (pets[pet[1]] ??= {})[RARITIES[Number(pet[2])]] = hash;

    const skin = internalname.startsWith(PET_SKIN_PREFIX) && skullHash(nbttag);

    if (!skin) continue;

    const id = internalname.slice(PET_SKIN_PREFIX.length);
    skins[id] = skin;
    const color = /^§./.exec(displayname)?.[0];

    if (color) skinColors[id] = color;
  }

  return { pets, skins, skinColors };
}

const readEssenceTextures = (items: APIData[]) =>
  Object.fromEntries(
    items
      .filter(({ internalname }) => internalname.startsWith("ESSENCE_"))
      .map(({ internalname, nbttag }) => [internalname, skullHash(nbttag)])
  );

function readAccessoryItems(items: APIData[]) {
  const accessories = new Map<string, { rank: number; apiId: string }>();

  for (const { internalname, lore, nbttag } of items) {
    const rarityLine = removeFormatting(lore?.at(-1) ?? "").trim();
    const kind = /^(.+?)(?: DUNGEON)? (?:ACCESSORY|HATCESSORY)$/.exec(rarityLine)?.[1];

    if (!kind) continue;

    const rarity = kind.replaceAll(" ", "_");
    // NEU gives each Abicase model and party hat color its own id.
    const variant = /(?:model|party_hat_color|party_hat_emoji):"([^"]+)"/.exec(nbttag)?.[1];

    accessories.set(internalname, {
      rank: RARITIES.findIndex((name) => name === rarity),
      apiId: variant ? internalname.replace(`_${variant.toUpperCase()}`, "") : internalname,
    });
  }

  return accessories;
}

// The wiki links these accessories, and NEU doesn't.
const MISSING_FAMILIES = [
  [
    "FISH_AFFINITY_TALISMAN",
    "FISH_AFFINITY_RING",
    "FISH_AFFINITY_ARTIFACT",
    "FISH_AFFINITY_RELIC",
    "FISH_AFFINITY_HEIRLOOM",
  ],
  ["WOLF_TALISMAN", "WOLF_RING", "WOLF_ARTIFACT"],
];

async function readAccessories(items: APIData[]) {
  const accessories = readAccessoryItems(items);
  const misc = await readJson("constants/misc.json");
  const parents = await readJson("constants/parents.json");

  const steps: [id: string, upgrade: string][] = [];

  for (const [id, upgrades] of Object.entries<string[]>(misc.talisman_upgrades)) {
    for (const upgrade of upgrades) steps.push([id, upgrade]);
  }

  // talisman_upgrades misses some steps, like Pesthunter Artifact to Relic.
  const families = Object.entries<string[]>(parents).map(([parent, children]) => [
    parent,
    ...children,
  ]);

  for (const ids of [...families, ...MISSING_FAMILIES]) {
    const family = ids.filter((id) => accessories.has(id));

    for (const id of family) {
      const { rank } = accessories.get(id)!;
      const higher = family.filter((other) => accessories.get(other)!.rank > rank);

      for (const upgrade of higher) steps.push([id, upgrade]);
    }
  }

  const upgradesById: Record<string, Set<string>> = {};

  for (const [id, upgrade] of steps) {
    const from = accessories.get(id);
    const to = accessories.get(upgrade);

    // NEU still lists the anniversary hats, which are helmets since 0.27.3.
    if (!from || !to || from.apiId === to.apiId) continue;
    // NEU lists a few lower tiers as upgrades, like Powder of the Many.
    if (to.rank < from.rank) continue;

    (upgradesById[from.apiId] ??= new Set()).add(to.apiId);
  }

  const ignored = misc.ignored_talisman.map((id: string) => accessories.get(id)?.apiId ?? id);

  return {
    ignored: [...new Set(ignored)].toSorted(),
    upgrades: Object.fromEntries(
      Object.entries(upgradesById).map(([id, upgrades]) => [id, [...upgrades].toSorted()])
    ),
  };
}

try {
  const [
    archive,
    { skills, version: skillsVersion },
    { collections, version: collectionsVersion },
  ] = await Promise.all([
    fetchOk(`https://codeload.github.com/${REPO}/tar.gz/${sha}`),
    fetchJson(HYPIXEL_SKILLS),
    fetchJson(HYPIXEL_COLLECTIONS),
  ]);
  await writeFile(join(dir, "repo.tar.gz"), Buffer.from(await archive.arrayBuffer()));
  execFileSync("tar", ["-xzf", "repo.tar.gz", "--strip-components=1"], { cwd: dir });

  const files = (await readdir(join(dir, "items"))).filter((file) => file.endsWith(".json"));
  const items = await Promise.all(files.map((file) => readJson(join("items", file))));
  const collectionList = readCollections(collections);
  const syncedBestiary = readBestiary(await readJson("constants/bestiary.json"));

  const generated: Record<string, unknown> = {
    "leveling.json": await readLeveling(skills),
    "collections.json": collectionList,
    "pets.json": await readPets(items),
    "pet-textures.json": readPetTextures(items),
    "essence-textures.json": readEssenceTextures(items),
    "accessories.json": await readAccessories(items),
    "textures-1.8.json": readTextures(minecraftItems, minecraftBlocks),
    "hotmlayout.json": readTreeLayout(await readJson("constants/hotmlayout.json"), "hotm"),
    "hotflayout.json": readTreeLayout(await readJson("constants/hotflayout.json"), "hotf"),
    "hoppity.json": readHoppity(await readJson("constants/hoppity.json")),
    "bestiary.json": syncedBestiary,
    "attribute-shards.json": readAttributeShards(
      await readJson("constants/attribute_shards.json"),
      items
    ),
    "essenceshops.json": readEssenceShops(await readJson("constants/essenceshops.json")),
    "garden.json": readGarden(await readJson("constants/garden.json")),
    "powers.json": readPowers(items),
    "kuudra-keys.json": readKuudraKeys(items),
    "trophyfish.json": readTrophyNames(await readJson("constants/trophyfish.json"), items),
    "pet-items.json": readPetItems(items),
    "stats.json": readStats({ bonuses: await readJson("constants/bonuses.json"), skills }),
    "petnums.json": readPetnums(await readJson("constants/petnums.json")),
    "source.json": {
      repo: `https://github.com/${REPO}`,
      sha,
      skills: { url: HYPIXEL_SKILLS, version: skillsVersion },
      collections: { url: HYPIXEL_COLLECTIONS, version: collectionsVersion },
    },
  };

  const boards = {
    collections: toBoardEntries(getCollectionBoards(collectionList)),
    bestiary: toBoardEntries(getBestiaryBoards(syncedBestiary)),
  };
  const oldBoards = JSON.parse(await readFile(boardsFile, "utf8"));
  checkBoards("collections", oldBoards.collections, boards.collections);
  checkBoards("bestiary", oldBoards.bestiary, boards.bestiary);

  const license = await readFile(join(dir, "LICENSE"), "utf8");
  await Promise.all([
    ...Object.entries(generated).map(([file, data]) =>
      writeFile(new URL(file, out), `${JSON.stringify(sortKeys(data), null, 2)}\n`)
    ),
    writeFile(boardsFile, `${JSON.stringify(boards, null, 2)}\n`),
    writeFile(
      new URL("NOTICE.md", out),
      `textures-1.8.json takes 1.8's block and item ids, names and variants from minecraft-data (https://github.com/PrismarineJS/minecraft-data), which its README licenses as MIT.\n\nThe skill XP tables and max levels in leveling.json and the skill stats in stats.json come from Hypixel's SkyBlock skills resource (${HYPIXEL_SKILLS}), version ${skillsVersion}. collections.json comes from Hypixel's SkyBlock collections resource (${HYPIXEL_COLLECTIONS}), version ${collectionsVersion}.\n\nThe rest of leveling.json, the other JSON files here, and the pet score table in stats.json are derived from NEU-REPO (https://github.com/${REPO}) at ${sha}, under its MIT license:\n\n${license}`
    ),
  ]);

  console.log(`synced ${sha}: ${Object.keys(generated).join(", ")}`);
} finally {
  await rm(dir, { recursive: true, force: true });
}
