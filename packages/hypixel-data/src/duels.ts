/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";
import {
  ARMOR,
  INVENTORY_SIZE,
  SIZE_WITHOUT_ARMOR,
  getHypixelMaterial,
  inRange,
  kitKey,
} from "./kits.ts";
import type { ItemStack } from "./item-stack.ts";
import { SKYWARS_KIT_ID } from "./skywars.ts";
import { getLegacyMaterialId } from "./legacy-items.ts";
import { findArmor } from "./armor.ts";
import dumped from "../data/duels-modes.json" with { type: "json" };

interface KitItem {
  slot: number;
  material: string;
  shared?: boolean;
  item: ItemStack;
}

interface Kit {
  name: string;
  items: KitItem[];
  armor?: Record<string, ItemStack>;
}

interface StoredItem {
  slot: number;
  token: string;
  material: string;
  copy: number;
  isKitItem: boolean;
}

const MODES = dumped.modes as Record<string, Record<string, ItemStack>>;
const DEFAULTS = dumped.defaults as Record<string, Record<string, string>>;
const KITS = dumped.kits as Record<string, Record<string, Kit>>;

const SHARED: Record<string, Map<string, ItemStack> | undefined> = {};

for (const [mode, kits] of Object.entries(KITS)) {
  const byMaterial = new Map<string, ItemStack>();

  for (const { material, shared, item } of Object.values(kits).flatMap((kit) => kit.items)) {
    if (shared && !byMaterial.has(material)) byMaterial.set(material, item);
  }

  SHARED[mode] = byMaterial;
}

const KIT_MODES = ["mw_duel", "blitz_duel", "sw_duel"] as const;
const KIT_MODE_KEY = new RegExp(`^(${KIT_MODES.join("|")})_(.+)$`);

const DAMAGE_DEPENDENT = ["potion", "monster_egg"];

function parseLayoutKey(key: string) {
  const name = key.replace(/^layout_/, "");
  const kit = KIT_MODE_KEY.exec(name);
  return kit ? { mode: kit[1], kit: kit[2] } : { mode: name.replace(/_layout$/, "") };
}

export const DUELS_DEFAULT_KEYS = Object.keys(DEFAULTS).map((mode) => `layout_${mode}_layout`);

export const DUELS_KITS = Object.entries(KITS).flatMap(([mode, kits]) =>
  Object.entries(kits).map(([kit, { name }]) => ({
    key: `layout_${mode}_${kit}`,
    name,
  }))
);

function findDuelsKit(mode: string, kit: string): Kit | undefined {
  const kits = KITS[mode];

  if (!kits) return undefined;
  if (kits[kit]) return kits[kit];
  if (mode !== "sw_duel") return kits[kitKey(kit)];

  // Mini's and Ranked's SkyWars Duel keys name the Mini picker's kits
  const id = SKYWARS_KIT_ID.exec(kit);

  if (!id) return kits[`mini_${kitKey(kit)}`] ?? kits[`insane_${kitKey(kit)}`];

  const [, type, menuMode, name] = id;
  const menu = type === "mini" || menuMode === "ranked" ? "mini" : "insane";

  return kits[`${menu}_${kitKey(name)}`];
}

export function duelsKitArmor(mode: (typeof KIT_MODES)[number], kit: string) {
  const armor = findDuelsKit(mode, kit)?.armor;
  return armor && findArmor(Object.values(armor));
}

const COPY_NUMBER = /_?(\d+)$/;

// A kit's own items are stored as <kit>_<material>_<number>
function parseToken(token: string, kitName: string | undefined) {
  const isKitItem = kitName !== undefined && token.startsWith(`${kitName}_`);
  const name = isKitItem ? token.slice(kitName.length + 1) : token;

  return {
    isKitItem,
    material: name.replace(COPY_NUMBER, ""),
    copy: Number(COPY_NUMBER.exec(token)?.[1] ?? 0),
  };
}

function findArmorSlot(material: string) {
  // Blitz's Shadow Knight and Shark wear a skull their editors leave out
  if (material === "skull_item") return ARMOR.helmet;

  const piece = Object.entries(ARMOR).find(([name]) => material.endsWith(`_${name}`));
  return piece?.[1];
}

function findBukkitMaterial(token: string) {
  const words = token.replace(COPY_NUMBER, "").split("_");

  for (let start = 0; start < words.length; start++) {
    const material = words.slice(start).join("_");
    if (DAMAGE_DEPENDENT.includes(material)) return material;
    if (getLegacyMaterialId(material.toUpperCase()) !== undefined) return material;
  }

  return undefined;
}

const getBukkitItem = (material: string) =>
  DAMAGE_DEPENDENT.includes(material) ? undefined : getHypixelMaterial(material.toUpperCase());

function getPlainItem(token: string) {
  const material = findBukkitMaterial(token);
  if (material === undefined) throw new Error(`No Duels item or Bukkit material for ${token}`);
  return getBukkitItem(material);
}

function findKitItem(kit: Kit, { material, copy, isKitItem }: StoredItem, layout: StoredItem[]) {
  const listed = kit.items.filter((item) => item.material === material);
  const sameKind = listed.filter(({ shared = false }) => shared !== isKitItem);
  const candidates = sameKind.length > 0 ? sameKind : listed;

  // A kit token's number follows its item's place in the picker's list
  const earlier = layout.filter(
    (other) => other.isKitItem === isKitItem && other.material === material && other.copy < copy
  );

  return candidates[earlier.length]?.item;
}

export function fromDuelsKit(
  stored: APIData | null | undefined,
  key: string
): (ItemStack | undefined)[] | undefined {
  const slots: (ItemStack | undefined)[] = Array.from({ length: INVENTORY_SIZE });
  const { mode, kit: kitName } = parseLayoutKey(key);
  const kit = kitName ? findDuelsKit(mode, kitName) : undefined;

  for (const [slot, item] of Object.entries(kit?.armor ?? {})) slots[Number(slot)] = item;

  if (!stored && kit) {
    for (const { slot, item } of kit.items) slots[slot] = item;

    return slots;
  }

  const layout = stored ?? DEFAULTS[mode];

  if (!layout) return;

  const items: StoredItem[] = [];

  for (const [slot, token] of Object.entries<string>(layout)) {
    if (token && inRange(Number(slot), SIZE_WITHOUT_ARMOR)) {
      items.push({ slot: Number(slot), token, ...parseToken(token, kitName) });
    }
  }

  for (const item of items) {
    const { slot, token, material } = item;
    const armorSlot = findArmorSlot(material);
    const isListed = kit?.items.some((listed) => listed.material === material);

    // Layouts saved before the editor hid armor still hold it
    if (armorSlot !== undefined && !isListed) {
      const bukkitMaterial = findBukkitMaterial(token);
      if (bukkitMaterial && !kit?.armor) slots[armorSlot] ??= getBukkitItem(bukkitMaterial);
      continue;
    }

    slots[slot] =
      MODES[mode]?.[material] ??
      (kit && findKitItem(kit, item, items)) ??
      SHARED[mode]?.get(material) ??
      getPlainItem(token);
  }

  return slots;
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("parseToken", () => {
    it("should split a stored item into its kit, material and copy number", () => {
      expect(parseToken("necromancer_diamond_spade_9", "necromancer")).toEqual({
        isKitItem: true,
        material: "diamond_spade",
        copy: 9,
      });
      expect(parseToken("water_bucket_2", undefined)).toEqual({
        isKitItem: false,
        material: "water_bucket",
        copy: 2,
      });
      expect(parseToken("stone_axe", "necromancer")).toEqual({
        isKitItem: false,
        material: "stone_axe",
        copy: 0,
      });
    });
  });
}
