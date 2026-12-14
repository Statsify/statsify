/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import data from "../data/minecraft-data.json" with { type: "json" };
import { DYE_COLORS, type ItemStack, withNamespace } from "./item-stack.ts";

const items: Record<string, string | undefined> = data.items;
const durability: Record<string, number | undefined> = data.durability;
const effects: Record<string, string | undefined> = data.effects;
const materials: Record<string, number | undefined> = data.materials;

export const POTION = 373;
export const SPAWN_EGG = 383;

// 1.8 potions keep their effect's id in the low four bits of Damage
const POTION_EFFECTS = [0, 10, 1, 12, 19, 6, 16, 0, 18, 5, 2, 8, 7, 13, 14, 0];
const LEVEL_II = 0x20;
export const SPLASH = 0x40_00;

const BANNER_PATTERNS: Record<string, string | undefined> = {
  b: "base",
  bl: "square_bottom_left",
  br: "square_bottom_right",
  tl: "square_top_left",
  tr: "square_top_right",
  bs: "stripe_bottom",
  ts: "stripe_top",
  ls: "stripe_left",
  rs: "stripe_right",
  cs: "stripe_center",
  ms: "stripe_middle",
  drs: "stripe_downright",
  dls: "stripe_downleft",
  ss: "small_stripes",
  cr: "cross",
  sc: "straight_cross",
  bt: "triangle_bottom",
  tt: "triangle_top",
  bts: "triangles_bottom",
  tts: "triangles_top",
  ld: "diagonal_left",
  rd: "diagonal_up_right",
  lud: "diagonal_up_left",
  rud: "diagonal_right",
  mc: "circle",
  mr: "rhombus",
  vh: "half_vertical",
  hh: "half_horizontal",
  vhr: "half_vertical_right",
  hhb: "half_horizontal_bottom",
  bo: "border",
  cbo: "curly_border",
  cre: "creeper",
  gra: "gradient",
  gru: "gradient_up",
  bri: "bricks",
  sku: "skull",
  flo: "flower",
  moj: "mojang",
};

export function getLegacyEffect(id: number) {
  const name = effects[id];
  return name ? withNamespace(name) : undefined;
}

export function getLegacyBannerPattern(code: string) {
  const name = BANNER_PATTERNS[code];
  if (!name) throw new Error(`No banner pattern ${code}`);
  return withNamespace(name);
}

// A banner's dye Damage runs the reverse of wool's order
export const getLegacyDye = (damage: number) => DYE_COLORS[15 - damage];

export function getLegacyItem(id: number, damage = 0): ItemStack | undefined {
  if (id === POTION) {
    const effect = getLegacyEffect(POTION_EFFECTS[damage & 0xf]);

    return {
      id: (damage & SPLASH) === 0 ? "minecraft:potion" : "minecraft:splash_potion",
      effects: effect ? [{ id: effect, amplifier: (damage & LEVEL_II) === 0 ? 0 : 1 }] : [],
    };
  }

  const name = items[`${id}:${damage}`] ?? items[id];
  if (!name) return;

  return {
    id: withNamespace(name),
    damage: durability[name] !== undefined && damage > 0 ? damage : undefined,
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
