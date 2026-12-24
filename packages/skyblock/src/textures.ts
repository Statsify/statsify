/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PET_TEXTURES } from "#data";
import { RARITIES, type ItemTexture, type ItemsResource, type Rarity, toRecord } from "#types";

const PLAYER_HEAD: ItemTexture = { kind: "item", id: 397, damage: 3 };

const NEAREST_RARITIES = toRecord(RARITIES, (rarity) => {
  const distance = (candidate: Rarity) =>
    Math.abs(RARITIES.indexOf(candidate) - RARITIES.indexOf(rarity));
  return RARITIES.toSorted((a, b) => distance(a) - distance(b));
});

export function getSkinHash(value: string): string | undefined {
  const { textures } = JSON.parse(Buffer.from(value, "base64").toString("utf8"));
  return textures?.SKIN?.url?.split("/").at(-1);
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
  const nearest = NEAREST_RARITIES[rarity].find((candidate) => textures[candidate]);

  return nearest ? { kind: "head", skin: textures[nearest]! } : PLAYER_HEAD;
}
