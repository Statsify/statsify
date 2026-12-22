/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";
import { INVENTORY_SIZE, getHypixelMaterial, inRange, kitKey } from "./kits.ts";
import type { ItemStack } from "./item-stack.ts";
import { findArmor } from "./armor.ts";
import dumped from "../data/skywars-kits.json" with { type: "json" };

interface SkyWarsKit {
  name: string;
  items: { slot?: number; token: string; item: ItemStack }[];
}

const KITS = dumped as Record<string, SkyWarsKit>;

const hasDefault = ({ items }: SkyWarsKit) =>
  items.length > 0 && items.every(({ slot }) => slot !== undefined);

export const SKYWARS_KITS = Object.entries(KITS)
  .filter(([, kit]) => hasDefault(kit))
  .map(([key, kit]) => ({ key, name: kit.name }));

// Ranked's kits, like kit_ranked_ranked_scout, hold Mini's items
const MENUS: Record<string, string | undefined> = {
  solo: "normal",
  team: "insane",
  ranked: "mini",
  mega: "mega",
};

// Only Normal's menu lists Rookie, yet Teams stores it as kit_supporting_team_rookie
const OTHER_MENU: Record<string, string | undefined> = { normal: "insane", insane: "normal" };

// Mega's Pyro is stored as pyromaniac
const RENAMED: Record<string, string | undefined> = {
  mega_pyromaniac: "mega_pyro",
};

type MythicalMenu = "normal" | "insane";

export const SKYWARS_KIT_ID = /^kit_([a-z]+)_([a-z]+)_(.+)$/;

function findSkyWarsKit(kit: string, mythicalMenu?: MythicalMenu) {
  if (KITS[kit]) return KITS[kit];

  const mythical = /^kit_mythical_(.+)$/.exec(kit);

  if (mythical) return mythicalMenu && KITS[`${mythicalMenu}_${kitKey(mythical[1])}`];

  const id = SKYWARS_KIT_ID.exec(kit);

  if (!id) return;

  const [, type, mode, storedName] = id;
  const menu = type === "mini" ? "mini" : MENUS[mode];

  if (!menu) return;

  const name = kitKey(storedName);
  const key = `${menu}_${name}`;
  const otherMenu = OTHER_MENU[menu];

  return KITS[RENAMED[key] ?? key] ?? (otherMenu && KITS[`${otherMenu}_${name}`]);
}

export function skyWarsKitArmor(kit: string, mythicalMenu?: MythicalMenu) {
  const dumpedKit = findSkyWarsKit(kit, mythicalMenu);

  if (!dumpedKit) return;

  // A listed head, like Frog's Hat, starts in the hotbar, not on the head
  const worn = dumpedKit.items.filter(({ item }) => item.id !== "minecraft:player_head");

  return findArmor(worn.map(({ item }) => item));
}

function withSortedEnchantments(key: string) {
  const [material, damage, enchantments] = key.split(":");

  if (!enchantments) return key;

  const ids = enchantments.split(",").map(Number);

  return `${material}:${damage}:${ids.toSorted((a, b) => a - b).join(",")}`;
}

function findListedItem({ items }: SkyWarsKit, key: string) {
  const sortedKey = withSortedEnchantments(key);
  const listed = items.find(({ token }) => token === sortedKey);

  if (listed) return listed.item;

  // Many layouts store a listed item without its enchantment ids
  const sameMaterial = items.filter(({ token }) => token.split(":", 2).join(":") === key);

  return sameMaterial.length === 1 ? sameMaterial[0].item : undefined;
}

function getUnlistedItem(key: string): ItemStack | undefined {
  const [material, damage, enchantments] = key.split(":");
  const item = getHypixelMaterial(material, Number(damage));
  return item && { ...item, enchanted: enchantments ? true : undefined };
}

export function fromSkyWarsKit(
  stored: APIData | null | undefined,
  kit: string
): (ItemStack | undefined)[] | undefined {
  const slots: (ItemStack | undefined)[] = Array.from({ length: INVENTORY_SIZE });
  const dumpedKit = findSkyWarsKit(kit);

  if (!stored) {
    if (!dumpedKit || !hasDefault(dumpedKit)) return;

    for (const { slot, item } of dumpedKit.items) {
      if (slot !== undefined) slots[slot] = item;
    }

    return slots;
  }

  const entries = Object.entries(stored).map(([key, value]) => ({
    key,
    value,
    listedItem: dumpedKit && findListedItem(dumpedKit, key),
  }));

  // Old kit versions can leave two items in a slot, and the current one wins
  entries.sort((a, b) => Number(Boolean(b.listedItem)) - Number(Boolean(a.listedItem)));

  for (const { key, value, listedItem } of entries) {
    const item = listedItem ?? getUnlistedItem(key);
    if (!item) continue;

    for (const slot of [value].flat().map(Number)) {
      if (inRange(slot, INVENTORY_SIZE)) slots[slot] ??= item;
    }
  }

  return slots;
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("withSortedEnchantments", () => {
    it("should sort enchantment ids as numbers and keep a key without any", () => {
      expect(withSortedEnchantments("GOLD_SWORD:0:34,16")).toBe("GOLD_SWORD:0:16,34");
      expect(withSortedEnchantments("ENCHANTED_BOOK:0:16,2,0")).toBe("ENCHANTED_BOOK:0:0,2,16");
      expect(withSortedEnchantments("DIAMOND_AXE:0")).toBe("DIAMOND_AXE:0");
    });
  });
}
