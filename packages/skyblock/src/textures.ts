/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { MATERIAL_IDS, PET_TEXTURES } from "#data";
import { prettify } from "@statsify/util";
import { RARITIES, type ItemTexture, type ItemsResource, type Rarity } from "#types";
import type { APIData } from "@statsify/util";

const DYE_COLOR_MASK = 0xf8_f8_f8;

const PLAYER_HEAD: ItemTexture = { kind: "item", id: 397, damage: 3 };

const NEAREST_RARITIES = Object.fromEntries(
  RARITIES.map((rarity, index) => {
    const distance = (candidate: Rarity) => Math.abs(RARITIES.indexOf(candidate) - index);
    return [rarity, RARITIES.toSorted((a, b) => distance(a) - distance(b))];
  })
) as Record<Rarity, Rarity[]>;

export function skinHash(value: string): string | undefined {
  const { textures } = JSON.parse(Buffer.from(value, "base64").toString("utf8"));
  return textures?.SKIN?.url?.split("/").at(-1);
}

export function getItemTexture(item: APIData): ItemTexture {
  const value = item.tag?.SkullOwner?.Properties?.textures?.[0]?.Value;
  const skin = value && skinHash(value);
  if (skin) return { kind: "head", skin };

  const color = item.tag?.display?.color;
  return {
    kind: "item",
    id: item.id,
    damage: item.Damage,
    ...(color === undefined ? {} : { color: color & DYE_COLOR_MASK }),
  };
}

export function getResourceTexture({
  skin,
  material,
  durability,
  color,
}: ItemsResource["items"][string]): ItemTexture | undefined {
  if (skin) return { kind: "head", skin };
  const id = MATERIAL_IDS[material];
  if (id === undefined) return undefined;

  const damage = durability ?? 0;
  if (color === undefined) return { kind: "item", id, damage };

  const [red, green, blue] = color.split(",").map(Number);
  return { kind: "item", id, damage, color: (red << 16) | (green << 8) | blue };
}

export function describeItem(items: ItemsResource | undefined, id: string) {
  const found = items?.items[id];
  return {
    name: found?.name ?? prettify(id),
    texture: found && getResourceTexture(found),
  };
}

interface PetTextureOptions {
  skin?: string | null;
  items?: ItemsResource;
}

export function getPetTexture(
  type: string,
  rarity: Rarity,
  { skin, items }: PetTextureOptions = {}
): ItemTexture {
  const skinned = skin && (PET_TEXTURES.skins[skin] ?? items?.items[`PET_SKIN_${skin}`]?.skin);
  if (skinned) return { kind: "head", skin: skinned };

  const textures = PET_TEXTURES.pets[type] ?? {};
  const hash =
    textures[rarity] ??
    NEAREST_RARITIES[rarity].map((candidate) => textures[candidate]).find(Boolean);

  return hash ? { kind: "head", skin: hash } : PLAYER_HEAD;
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getItemTexture", () => {
    it("should round a dyed color down to the nearest 8 a channel", () => {
      expect(
        getItemTexture({
          id: 301,
          Count: 1,
          Damage: 0,
          tag: { display: { color: 0x0f_10_17 } },
        })
      ).toMatchObject({ color: 0x08_10_10 });
    });
  });
}
