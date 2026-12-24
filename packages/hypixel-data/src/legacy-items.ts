/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import data from "../data/minecraft-data.json" with { type: "json" };
import { type ItemStack, withNamespace } from "./item-stack.ts";

const items: Record<string, string | undefined> = data.items;
const effects: Record<string, string | undefined> = data.effects;
const materials: Record<string, number | undefined> = data.materials;

export const POTION = 373;
export const SPAWN_EGG = 383;

// 1.8 potions keep their effect's id in the low four bits of Damage
const POTION_EFFECTS = [0, 10, 1, 12, 19, 6, 16, 0, 18, 5, 2, 8, 7, 13, 14, 0];
const LEVEL_II = 0x20;
const SPLASH = 0x40_00;

export function getLegacyEffect(id: number) {
  const name = effects[id];
  return name ? withNamespace(name) : undefined;
}

export function getLegacyItem(id: number, damage = 0): ItemStack | undefined {
  if (id === POTION) {
    const effect = getLegacyEffect(POTION_EFFECTS[damage & 0xf]);

    return {
      id: (damage & SPLASH) === 0 ? "minecraft:potion" : "minecraft:splash_potion",
      effects: effect ? [{ id: effect, amplifier: (damage & LEVEL_II) === 0 ? 0 : 1 }] : [],
    };
  }

  const variant = items[`${id}:${damage}`];
  const name = variant ?? items[id];

  if (!name) return;

  return {
    id: withNamespace(name),
    damage: variant === undefined && damage > 0 ? damage : undefined,
  };
}

export const getLegacyMaterialId = (name: string) => materials[name];

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getLegacyItem", () => {
    it("should decode a potion's effect, level and splash from its Damage", () => {
      expect(getLegacyItem(POTION, 0)).toEqual({ id: "minecraft:potion", effects: [] });
      expect(getLegacyItem(POTION, 8194)).toEqual({
        id: "minecraft:potion",
        effects: [{ id: "minecraft:speed", amplifier: 0 }],
      });
      expect(getLegacyItem(POTION, 8226)).toEqual({
        id: "minecraft:potion",
        effects: [{ id: "minecraft:speed", amplifier: 1 }],
      });
      expect(getLegacyItem(POTION, 16_418)).toEqual({
        id: "minecraft:splash_potion",
        effects: [{ id: "minecraft:speed", amplifier: 1 }],
      });
    });
  });
}
