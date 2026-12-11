/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ACCESSORY_UPGRADES } from "#data";
import { add } from "@statsify/math";
import { decodeInventory } from "#nbt";
import { getHotmLevel } from "./hotm.ts";
import { getSlayerLevel } from "./slayers.ts";
import { toItemView } from "#items";
import type { ItemView, ItemsResource, Rarity } from "#types";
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

function getAccessoryPower(id: string, rarity: Rarity | undefined, contacts: number) {
  const power = (rarity && ACCESSORY_POWER[rarity]) ?? 0;
  if (id === "HEGEMONY_ARTIFACT") return power * 2;
  if (id === "ABICASE") return power + Math.floor(contacts / 2);
  return power;
}

export function getAccessories(member: APIData, items: ItemsResource): AccessoriesSection | null {
  const bag = member.inventory?.bag_contents?.talisman_bag;
  if (!bag) return null;

  const contacts = member.nether_island_player_data?.abiphone?.active_contacts?.length ?? 0;

  const views = decodeInventory(bag)
    .filter((item) => item !== null)
    .map(toItemView)
    .filter((view) => !isFormerAccessory(view, items))
    .map((view) => ({ ...view, power: getAccessoryPower(view.id, view.rarity, contacts) }))
    .sort((a, b) => b.power - a.power);

  const hasPrism = member.rift?.access?.consumed_prism === true;
  const counted = new Set(hasPrism ? ["RIFT_PRISM"] : []);
  const owned = new Set([...counted, ...views.map(({ id }) => id)]);
  const active: typeof views = [];

  for (const view of views) {
    // Variants list each other, while a higher tier doesn't list its lower one.
    const replaced =
      counted.has(view.id) ||
      getUpgrades(view.id).some(
        (id) => counted.has(id) || (owned.has(id) && !getUpgrades(id).includes(view.id))
      );

    if (!replaced) {
      active.push(view);
      counted.add(view.id);
    }
  }

  const hotmTier = getHotmLevel(member).level;
  const meetsRequirements = ({ id }: ItemView) =>
    (items.items[id]?.requirements ?? []).every((requirement) =>
      requirement.type === "SLAYER"
        ? getSlayerLevel(member, requirement.boss).level >= requirement.level
        : hotmTier >= requirement.tier
    );

  const storage = member.accessory_bag_storage;
  const eligible = active.filter(meetsRequirements);

  return {
    accessoryPower: add(
      ...eligible.map(({ power }) => power),
      hasPrism ? getAccessoryPower("RIFT_PRISM", "RARE", 0) : 0
    ),
    selectedPower: storage?.selected_power,
    activeCount: eligible.length + Number(hasPrism),
  };
}
