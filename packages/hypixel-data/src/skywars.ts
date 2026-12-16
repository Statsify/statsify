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

export interface SkyWarsKit {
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

function findSkyWarsKit(kit: string, mythicalMenu?: MythicalMenu) {
  if (KITS[kit]) return KITS[kit];

  const mythical = /^kit_mythical_(.+)$/.exec(kit);
  if (mythical) return mythicalMenu && KITS[`${mythicalMenu}_${kitKey(mythical[1])}`];

  const id = /^kit_([a-z]+)_([a-z]+)_(.+)$/.exec(kit);
  const menu = id && (id[1] === "mini" ? "mini" : MENUS[id[2]]);
  if (!id || !menu) return undefined;

  const name = kitKey(id[3]);
  const key = `${menu}_${name}`;
  const otherMenu = OTHER_MENU[menu];
  return KITS[RENAMED[key] ?? key] ?? (otherMenu && KITS[`${otherMenu}_${name}`]);
}

export function skyWarsKitArmor(kit: string, mythicalMenu?: MythicalMenu) {
  const items = findSkyWarsKit(kit, mythicalMenu)?.items;
  // A listed head, like Frog's Hat, starts in the hotbar, not on the head
  return (
    items &&
    findArmor(items.map(({ item }) => item).filter(({ id }) => id !== "minecraft:player_head"))
  );
}

function withSortedEnchantments(key: string) {
  const [material, damage, enchantments] = key.split(":");
  const ids = enchantments
    ?.split(",")
    .map(Number)
    .toSorted((a, b) => a - b);
  return [material, damage, ...(ids ? [ids.join(",")] : [])].join(":");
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

  const listed = new Map(dumpedKit?.items.map(({ token, item }) => [token, item]));
  const byMaterial = Map.groupBy(dumpedKit?.items ?? [], ({ token }) =>
    token.split(":").slice(0, 2).join(":")
  );

  // Many layouts store a listed item without its enchantment ids
  const findListed = (key: string) => {
    const sameMaterial = byMaterial.get(key);
    return (
      listed.get(withSortedEnchantments(key)) ??
      (sameMaterial?.length === 1 ? sameMaterial[0].item : undefined)
    );
  };

  // Old kit versions can leave two items in a slot, and the current one wins
  const entries = Object.entries(stored)
    .map(([key, value]) => ({ key, value, listedItem: findListed(key) }))
    .toSorted((a, b) => Number(b.listedItem !== undefined) - Number(a.listedItem !== undefined));

  for (const { key, value, listedItem } of entries) {
    const [material, damage, enchantments] = key.split(":");
    const plain = getHypixelMaterial(material, Number(damage));
    const item = listedItem ?? (plain && { ...plain, enchanted: enchantments ? true : undefined });
    if (!item) continue;

    for (const slot of [value].flat().map(Number)) {
      if (inRange(slot, INVENTORY_SIZE) && !slots[slot]) slots[slot] = item;
    }
  }

  return slots;
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("skyWarsKitArmor", () => {
    it("should read a Mythical kit from the menu it was picked in", () => {
      const purple = { material: "leather", color: 0x80_00_80 } as const;
      expect(skyWarsKitArmor("kit_mythical_end-lord", "normal")).toEqual({
        chestplate: purple,
        leggings: purple,
        boots: purple,
      });
      expect(skyWarsKitArmor("kit_mythical_end-lord", "insane")).toEqual({
        chestplate: { ...purple, enchanted: true },
        leggings: { ...purple, enchanted: true },
        boots: { ...purple, enchanted: true },
      });
      expect(skyWarsKitArmor("kit_mythical_end-lord")).toBeUndefined();
    });
  });
}
