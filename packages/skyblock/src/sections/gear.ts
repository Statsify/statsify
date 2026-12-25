/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { decodeContainers, decodeSlots, getRarityLine, toItemView } from "#items";
import { decodeInventory } from "#nbt";
import type { APIData } from "@statsify/util";
import type { ItemView, Slots } from "#types";

const ARMOR_PIECES = ["HELMET", "CHESTPLATE", "LEGGINGS", "BOOTS"] as const;

const EQUIPMENT_PIECES = [
  "EQUIPMENT_SLOT_1",
  "EQUIPMENT_SLOT_2",
  "EQUIPMENT_SLOT_3",
  "EQUIPMENT_SLOT_4",
] as const;

export interface GearSection {
  armor: Slots;
  // Equipment goes necklace, cloak, belt, then gloves.
  equipment: Slots;
  wardrobeSets: number;
  equipmentSets: number;
  weapons: ItemView[];
  weaponCount: number;
}

const WEAPON_LIMIT = 4;

// The rarity line ends with the item type, as in "EPIC BOW".
const WEAPON_LINE = /\b(?:SWORD|LONGSWORD|BOW|GAUNTLET|WAND)$/;

export const isWeapon = (item: APIData) =>
  WEAPON_LINE.test(getRarityLine(item.tag?.display?.Lore ?? []));

async function getWeapons(member: APIData) {
  const weapons: ItemView[] = [];

  for await (const item of decodeContainers(member)) {
    if (isWeapon(item)) weapons.push(toItemView(item));
  }

  return weapons;
}

function getSavedSets(loadout: APIData, pieces: typeof ARMOR_PIECES | typeof EQUIPMENT_PIECES) {
  const saved = new Set<number>();

  for (const [slot, set] of Object.entries<APIData>(loadout)) {
    if (slot === "equipped_set") continue;

    const hasPiece = pieces.some((piece) => set[piece] && decodeInventory(set[piece])[0]);
    if (hasPiece) saved.add(Number(slot));
  }

  return saved;
}

const SETS_PER_PAGE = 9;
const PAGE_SIZE = SETS_PER_PAGE * ARMOR_PIECES.length;

// Old saves keep pages of 36, with a set in each column of nine.
function getOldWardrobeSets(contents: APIData) {
  const saved = new Set<number>();

  for (const [index, piece] of decodeInventory(contents).entries()) {
    const page = Math.floor(index / PAGE_SIZE);
    const column = index % SETS_PER_PAGE;
    if (piece) saved.add(page * SETS_PER_PAGE + column + 1);
  }

  return saved;
}

// The worn set's pieces are on the player, and some saves leave its empty slot out.
function countSets(saved: Set<number>, worn: Slots, wornSlot = 0) {
  const wornIsUnsaved = wornSlot > 0 && worn.some(Boolean) && !saved.has(wornSlot);
  return wornIsUnsaved ? saved.size + 1 : saved.size;
}

function countWardrobeSets(member: APIData, worn: Slots) {
  // Saves without equipped_set name the worn slot only in the old key.
  const wornSlot = member.inventory?.wardrobe_equipped_slot;
  const loadout = member.loadout?.armor;

  if (loadout) {
    const saved = getSavedSets(loadout, ARMOR_PIECES);
    return countSets(saved, worn, loadout.equipped_set ?? wornSlot);
  }

  const contents = member.inventory?.wardrobe_contents;

  if (!contents) return 0;

  return countSets(getOldWardrobeSets(contents), worn, wornSlot);
}

function countEquipmentSets(member: APIData, worn: Slots) {
  const loadout = member.loadout?.equipment ?? {};
  return countSets(getSavedSets(loadout, EQUIPMENT_PIECES), worn, loadout.equipped_set);
}

export async function getGear(member: APIData): Promise<GearSection | null> {
  const inventory = member.inventory;

  if (!inventory?.inv_contents) return null;

  // The armor inventory runs from the boots up.
  const armor = inventory.inv_armor
    ? decodeSlots(inventory.inv_armor).toReversed()
    : [null, null, null, null];

  const equipment = inventory.equipment_contents
    ? decodeSlots(inventory.equipment_contents)
    : [null, null, null, null];

  const weapons = await getWeapons(member);

  return {
    armor,
    equipment,
    wardrobeSets: countWardrobeSets(member, armor),
    equipmentSets: countEquipmentSets(member, equipment),
    weapons: weapons.slice(0, WEAPON_LIMIT),
    weaponCount: weapons.length,
  };
}
