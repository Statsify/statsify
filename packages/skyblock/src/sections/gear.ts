/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { decodeSlots } from "#items";
import { removeFormatting, type APIData } from "@statsify/util";
import type { ItemView, Slots } from "#types";

const ARMOR_PIECES = ["HELMET", "CHESTPLATE", "LEGGINGS", "BOOTS"] as const;

const EQUIPMENT_PIECES = [
  "EQUIPMENT_SLOT_1",
  "EQUIPMENT_SLOT_2",
  "EQUIPMENT_SLOT_3",
  "EQUIPMENT_SLOT_4",
] as const;

export interface GearSection {
  // Armor goes from helmet to boots.
  armor: Slots;
  // Equipment goes necklace, cloak, belt, then gloves.
  equipment: Slots;
  wardrobeSets: number;
  equipmentSets: number;
  weapons: ItemView[];
}

// The rarity line ends with the item type, as in "EPIC BOW".
const WEAPON_LINE = /\b(?:SWORD|LONGSWORD|BOW|GAUNTLET|WAND)$/;

export const isWeapon = (item: ItemView) =>
  WEAPON_LINE.test(removeFormatting(item.lore.at(-1) ?? "").trim());

function countSavedSets(
  { equipped_set: wornSlot, ...saved }: APIData,
  pieces: typeof ARMOR_PIECES | typeof EQUIPMENT_PIECES,
  worn: Slots
) {
  return Object.entries<APIData>(saved).filter(([slot, set]) =>
    // The worn set's pieces are on the player, not in its slot.
    Number(slot) === wornSlot
      ? worn.some(Boolean)
      : pieces.some((piece) => set[piece] && decodeSlots(set[piece])[0])
  ).length;
}

function countWardrobeSets(member: APIData, worn: Slots) {
  const loadout = member.loadout?.armor;
  if (loadout) return countSavedSets(loadout, ARMOR_PIECES, worn);

  const contents = member.inventory?.wardrobe_contents;
  if (!contents) return 0;

  // Old saves keep pages of 36, with a set in each column of nine.
  const slots = decodeSlots(contents);
  let sets = 0;
  for (let page = 0; page * 36 < slots.length; page++) {
    for (let column = 0; column < 9; column++) {
      if (ARMOR_PIECES.some((_, row) => slots[page * 36 + row * 9 + column])) sets++;
    }
  }
  return sets;
}

export function getGear(member: APIData): GearSection | null {
  const inventory = member.inventory;
  if (!inventory?.inv_contents) return null;

  // The armor inventory runs from the boots up.
  const armor = inventory.inv_armor
    ? decodeSlots(inventory.inv_armor).toReversed()
    : [null, null, null, null];

  const equipment = inventory.equipment_contents
    ? decodeSlots(inventory.equipment_contents)
    : [null, null, null, null];

  return {
    armor,
    equipment,
    wardrobeSets: countWardrobeSets(member, armor),
    equipmentSets: countSavedSets(member.loadout?.equipment ?? {}, EQUIPMENT_PIECES, equipment),
    weapons: decodeSlots(inventory.inv_contents).filter(
      (item): item is ItemView => item !== null && isWeapon(item)
    ),
  };
}
