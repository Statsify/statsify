/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PETS } from "#data";
import { PET_RARITIES, boostedRarity, getPetLevel } from "#leveling";
import { RARITIES, type ItemTexture, type ItemsResource, type Level, type Rarity } from "#types";
import { add } from "@statsify/math";
import { getPetTexture } from "#textures";
import { prettify, type APIData } from "@statsify/util";

export interface PetsSection {
  score: number;
  active?: PetView;
  pets: PetView[];
}

interface PetView {
  uuid?: string;
  type: string;
  name: string;
  rarity: Rarity;
  level: Level;
  active: boolean;
  texture: ItemTexture;
}

function toPetView(pet: APIData, items: ItemsResource | undefined): PetView {
  const rarity = boostedRarity(pet);

  return {
    uuid: pet.uuid ?? undefined,
    type: pet.type,
    name: PETS.id_to_display_name[pet.type] ?? prettify(pet.type),
    rarity,
    level: getPetLevel(pet, rarity),
    active: pet.active,
    texture: getPetTexture(pet, rarity, items),
  };
}

export function getPets(member: APIData, items?: ItemsResource): PetsSection {
  const raw: APIData[] = member.pets_data?.pets ?? [];
  const views = raw.map((pet) => toPetView(pet, items));

  const best = new Map<string, { points: number; level: Level }>();
  for (const { type, rarity, level } of views) {
    const points = PET_RARITIES.indexOf(rarity) + 1;
    if (points === 0) continue;

    const seen = best.get(type);
    if (!seen || points > seen.points || (points === seen.points && level.level > seen.level.level))
      best.set(type, { points, level });
  }

  const pets = views.toSorted(
    (a, b) =>
      Number(b.active) - Number(a.active) ||
      RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity) ||
      b.level.xp - a.level.xp
  );

  return {
    score: add(
      ...Array.from(
        best.values(),
        ({ points, level }) => points + Number(level.level === level.maxLevel)
      )
    ),
    active: pets.find((pet) => pet.active),
    pets,
  };
}
