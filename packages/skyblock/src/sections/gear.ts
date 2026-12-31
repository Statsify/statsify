/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { decodeContainers, decodeSlots, getRarityLine, toItemView } from "#items";
import { decodeInventory } from "#nbt";
import { getItemTexture } from "#textures";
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

async function getWeapons(member: APIData) {
  const weapons: ItemView[] = [];

  for await (const item of decodeContainers(member)) {
    const rarityLine = getRarityLine(item.tag?.display?.Lore ?? []);
    if (WEAPON_LINE.test(rarityLine)) weapons.push(toItemView(item));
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

const LEGACY_ARMOR = ["leather", "chainmail", "iron", "diamond", "gold"] as const;
const HYPIXEL_ARMOR = ["copper", "netherite"] as const;

type ArmorMaterial = (typeof LEGACY_ARMOR | typeof HYPIXEL_ARMOR)[number];

const getArmorIds = (
  materials: typeof LEGACY_ARMOR | typeof HYPIXEL_ARMOR,
  { firstId, stride }: { firstId: number; stride: number }
) =>
  materials.flatMap((material, set) =>
    ARMOR_PIECES.map((_, slot) => [firstId + set * stride + slot, { material, slot }] as const)
  );

const ARMOR_IDS = new Map([
  // 1.8 numbers armor from 298, helmet to boots for each material in turn.
  ...getArmorIds(LEGACY_ARMOR, { firstId: 298, stride: 4 }),
  // Hypixel numbers copper and netherite from 501, five tools before armor.
  ...getArmorIds(HYPIXEL_ARMOR, { firstId: 506, stride: 9 }),
]);

// 1.8's mob skulls by damage, where 3 is the player head.
const SKULL_ID = 397;
const SKULLS = ["skeleton", "wither_skeleton", "zombie", undefined, "creeper"] as const;

type SkinArmorPiece =
  | {
      material: ArmorMaterial;
      color?: number;
      enchanted: boolean;
    }
  | { head: string }
  | { skull: NonNullable<(typeof SKULLS)[number]> };

export type SkinArmor = Partial<Record<Lowercase<(typeof ARMOR_PIECES)[number]>, SkinArmorPiece>>;

function toSkinArmor(armor: (APIData | null)[]): SkinArmor {
  const pieces = armor.map((item, slot): SkinArmorPiece | undefined => {
    if (!item) return;

    const texture = getItemTexture(item);

    if (texture.kind === "head") return slot === 0 ? { head: texture.skin } : undefined;

    const skull = slot === 0 && texture.id === SKULL_ID ? SKULLS[texture.damage] : undefined;

    if (skull) return { skull };

    const piece = ARMOR_IDS.get(texture.id);

    if (piece?.slot !== slot) return;

    return {
      material: piece.material,
      color: texture.color,
      enchanted: item.tag?.ench !== undefined,
    };
  });

  return Object.fromEntries(
    ARMOR_PIECES.map((piece, index) => [piece.toLowerCase(), pieces[index]])
  );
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

// The armor inventory runs from the boots up.
const getWornArmor = (inventory: APIData) =>
  inventory.inv_armor
    ? decodeInventory(inventory.inv_armor).toReversed()
    : [null, null, null, null];

export function getArmor(member: APIData): SkinArmor | null {
  const inventory = member.inventory;
  if (!inventory?.inv_contents) return null;
  return toSkinArmor(getWornArmor(inventory));
}

export async function getGear(member: APIData): Promise<GearSection | null> {
  const inventory = member.inventory;

  if (!inventory?.inv_contents) return null;

  const armor = getWornArmor(inventory).map((item) => item && toItemView(item));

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

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("toSkinArmor", () => {
    it("should map 1.8 armor ids and mob skulls", () => {
      expect(
        toSkinArmor([
          { id: 397, Damage: 2 },
          { id: 299, tag: { ench: [], display: { color: 0xf8_00_00 } } },
          { id: 316 },
          { id: 313 },
        ])
      ).toEqual({
        helmet: { skull: "zombie" },
        chestplate: { material: "leather", color: 0xf8_00_00, enchanted: true },
        leggings: { material: "gold", enchanted: false },
        boots: { material: "diamond", enchanted: false },
      });
    });

    it("should map Hypixel's copper and netherite armor ids", () => {
      expect(toSkinArmor([{ id: 506 }, { id: 516 }, { id: 508 }, { id: 518 }])).toEqual({
        helmet: { material: "copper", enchanted: false },
        chestplate: { material: "netherite", enchanted: false },
        leggings: { material: "copper", enchanted: false },
        boots: { material: "netherite", enchanted: false },
      });

      expect(toSkinArmor([{ id: 510 }, { id: 505 }, null, null])).toEqual({});
    });

    it("should leave off a piece in the wrong slot or a bare player head", () => {
      expect(
        toSkinArmor([{ id: 397, Damage: 3 }, { id: 301 }, { id: 397, Damage: 4 }, null])
      ).toEqual({});
    });
  });
}
