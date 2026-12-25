/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { ARMOR } from "./kits.ts";
import type { ItemStack } from "./item-stack.ts";
import { SKIN_HOST } from "./hypixel.ts";

const MATERIALS = {
  leather: "leather",
  chainmail: "chainmail",
  iron: "iron",
  golden: "gold",
  diamond: "diamond",
} as const;

type ArmorMaterial = (typeof MATERIALS)[keyof typeof MATERIALS];

type Skull = "skeleton" | "wither_skeleton" | "zombie" | "creeper";

type ArmorPiece =
  | { material: ArmorMaterial; color?: number; enchanted?: boolean }
  | { head: string }
  | { skull: Skull };

export type Armor = Partial<Record<keyof typeof ARMOR, ArmorPiece>>;

const SKULLS: Record<string, Skull | undefined> = {
  "minecraft:skeleton_skull": "skeleton",
  "minecraft:wither_skeleton_skull": "wither_skeleton",
  "minecraft:zombie_head": "zombie",
  "minecraft:creeper_head": "creeper",
};

const PIECE = new RegExp(
  `^minecraft:(${Object.keys(MATERIALS).join("|")})_(helmet|chestplate|leggings|boots)$`
);
const SKIN_HASH = new RegExp(`^https://${SKIN_HOST.replaceAll(".", "\\.")}/texture/([\\da-f]+)$`);

export function findArmor(items: Iterable<ItemStack | undefined>): Armor {
  const armor: Armor = {};

  for (const item of items) {
    if (!item) continue;

    if (item.id === "minecraft:player_head") {
      const head = item.skin && SKIN_HASH.exec(item.skin)?.[1];
      if (head) armor.helmet ??= { head };
      continue;
    }

    const skull = SKULLS[item.id];

    if (skull) {
      armor.helmet ??= { skull };
      continue;
    }

    const piece = PIECE.exec(item.id);

    if (piece) {
      armor[piece[2] as keyof typeof ARMOR] ??= {
        material: MATERIALS[piece[1] as keyof typeof MATERIALS],
        color: item.color,
        enchanted: item.enchanted,
      };
    }
  }

  return armor;
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("findArmor", () => {
    it("should keep only armor, player heads and mob skulls", () => {
      const head = "51e05727d64ff697e27a13f69d88131f4e7d9b81d18e1c2581b1cdc4492e40";
      expect(
        findArmor([
          { id: "minecraft:leather_boots", color: 0 },
          undefined,
          { id: "minecraft:golden_chestplate", enchanted: true },
          { id: "minecraft:iron_chestplate" },
          {
            id: "minecraft:player_head",
            enchanted: true,
            skin: `https://textures.minecraft.net/texture/${head}`,
          },
        ])
      ).toEqual({
        boots: { material: "leather", color: 0 },
        chestplate: { material: "gold", enchanted: true },
        helmet: { head },
      });
      expect(
        findArmor([{ id: "minecraft:carved_pumpkin" }, { id: "minecraft:wither_skeleton_skull" }])
      ).toEqual({
        helmet: { skull: "wither_skeleton" },
      });
      expect(findArmor([{ id: "minecraft:dragon_head" }])).toEqual({});
    });
  });
}
