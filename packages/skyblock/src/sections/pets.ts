/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { boostedRarity, getPetLevel, getPetScore } from "#leveling";
import { RARITIES, type ItemTexture, type ItemsResource, type Level, type Rarity } from "#types";
import { getPetName } from "#data";
import { getPetTexture, resourceTexture } from "#textures";
import type { APIData } from "@statsify/util";

export interface PetsSection {
  score: number;
  active?: PetView;
  pets: PetView[];
  totalXp: number;
}

export interface PetView {
  uuid?: string;
  uniqueId?: string;
  type: string;
  name: string;
  rarity: Rarity;
  level: Level;
  heldItem?: string;
  heldItemTexture?: ItemTexture;
  candyUsed: number;
  active: boolean;
  texture: ItemTexture;
}

function toPetView(pet: APIData, items: ItemsResource | undefined): PetView {
  const rarity = boostedRarity(pet);
  const heldItem = pet.heldItem ? items?.items[pet.heldItem] : undefined;

  return {
    uuid: pet.uuid ?? undefined,
    uniqueId: pet.uniqueId ?? undefined,
    type: pet.type,
    name: getPetName(pet.type),
    rarity,
    level: getPetLevel(pet, rarity),
    heldItem: pet.heldItem ?? undefined,
    heldItemTexture: heldItem && resourceTexture(heldItem),
    candyUsed: pet.candyUsed ?? 0,
    active: pet.active,
    texture: getPetTexture(pet.type, rarity, { skin: pet.skin, items }),
  };
}

export function getPets(member: APIData, items?: ItemsResource): PetsSection {
  const raw = [...(member.pets_data?.pets ?? [])];
  // The Rift keeps Montezuma apart, and its active means summoned there.
  const montezuma = member.rift?.dead_cats?.montezuma;
  if (montezuma) raw.push({ ...montezuma, active: false });

  const pets = raw
    .map((pet) => toPetView(pet, items))
    .sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity) ||
        b.level.xp - a.level.xp
    );

  return {
    score: getPetScore(member),
    active: pets.find((pet) => pet.active),
    pets,
    totalXp: member.player_stats?.pets?.total_exp_gained ?? 0,
  };
}
