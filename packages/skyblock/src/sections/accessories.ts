/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ACCESSORY_UPGRADES } from "#data";
import { decodeInventory } from "#nbt";
import { getHotmLevel } from "./hotm.ts";
import { getSlayerLevel } from "./slayers.ts";
import { toItemView } from "#items";
import type { ItemRequirement, ItemView, ItemsResource, Rarity } from "#types";
import type { APIData } from "@statsify/util";

export interface AccessoriesSection {
  accessoryPower: number;
  selectedPower?: string;
  activeCount: number;
}

const ACCESSORY_POWER: Partial<Record<Rarity, number>> = {
  COMMON: 3,
  UNCOMMON: 5,
  RARE: 8,
  EPIC: 12,
  LEGENDARY: 16,
  MYTHIC: 22,
};

// Some old hats aren't in the items resource, and their rarity marks them.
const isFormerAccessory = ({ id, rarity }: ItemView, items: ItemsResource) => {
  const category = items.items[id]?.category;
  return (
    rarity === "SPECIAL" ||
    rarity === "VERY_SPECIAL" ||
    (category !== undefined && category !== "ACCESSORY")
  );
};

const getUpgrades = (id: string) => ACCESSORY_UPGRADES[id] ?? [];

// Variants list each other, while a higher tier doesn't list its lower one.
const isVariant = (a: string, b: string) =>
  getUpgrades(a).includes(b) && getUpgrades(b).includes(a);

function getAccessoryPower(id: string, rarity: Rarity | undefined, contacts: number) {
  const power = (rarity && ACCESSORY_POWER[rarity]) ?? 0;

  if (id === "HEGEMONY_ARTIFACT") return power * 2;
  if (id === "ABICASE") return power + Math.floor(contacts / 2);

  return power;
}

function getBagItems(blob: APIData, contacts: number, items: ItemsResource) {
  const bagItems: (ItemView & { power: number })[] = [];

  for (const nbt of decodeInventory(blob)) {
    if (!nbt) continue;

    const view = toItemView(nbt);

    if (isFormerAccessory(view, items)) continue;

    bagItems.push({ ...view, power: getAccessoryPower(view.id, view.rarity, contacts) });
  }

  return bagItems.toSorted((a, b) => b.power - a.power);
}

// The stronger of two variants in one bag is counted first.
function getReplacement(id: string, counted: Set<string>, owned: Set<string>) {
  const upgrades = getUpgrades(id);

  return (
    upgrades.find((upgrade) => counted.has(upgrade)) ??
    upgrades.find((upgrade) => owned.has(upgrade) && !isVariant(id, upgrade))
  );
}

const meetsRequirement = (member: APIData, requirement: ItemRequirement) =>
  requirement.type === "SLAYER"
    ? getSlayerLevel(member, requirement.boss).level >= requirement.level
    : getHotmLevel(member).level >= requirement.tier;

export function getAccessories(member: APIData, items: ItemsResource): AccessoriesSection | null {
  const blob = member.inventory?.bag_contents?.talisman_bag;

  if (!blob) return null;

  const contacts = member.nether_island_player_data?.abiphone?.active_contacts?.length ?? 0;
  const bagItems = getBagItems(blob, contacts, items);

  const hasPrism = member.rift?.access?.consumed_prism === true;
  const counted = new Set(hasPrism ? ["RIFT_PRISM"] : []);
  const owned = new Set([...counted, ...bagItems.map(({ id }) => id)]);

  let activeCount = Number(hasPrism);
  let accessoryPower = hasPrism ? getAccessoryPower("RIFT_PRISM", "RARE", 0) : 0;

  for (const { id, power } of bagItems) {
    if (counted.has(id) || getReplacement(id, counted, owned)) continue;

    counted.add(id);

    const requirements = items.items[id]?.requirements ?? [];

    if (requirements.every((requirement) => meetsRequirement(member, requirement))) {
      activeCount++;
      accessoryPower += power;
    }
  }

  return {
    accessoryPower,
    selectedPower: member.accessory_bag_storage?.selected_power,
    activeCount,
  };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getAccessoryPower", () => {
    it("should count the Hegemony Artifact twice", () => {
      expect(getAccessoryPower("HEGEMONY_ARTIFACT", "LEGENDARY", 0)).toBe(32);
    });

    it("should add one power to the Abicase for every two contacts", () => {
      expect(getAccessoryPower("ABICASE", "RARE", 3)).toBe(9);
      expect(getAccessoryPower("ABICASE", "RARE", 4)).toBe(10);
    });
  });
}
