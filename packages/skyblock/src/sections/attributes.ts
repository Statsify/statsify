/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ATTRIBUTE_SHARDS } from "#data";
import { add } from "@statsify/math";
import { getLevel } from "#leveling";
import type { Rarity } from "#types";
import type { APIData } from "@statsify/util";

export interface AttributesSection {
  attributes: {
    id: string;
    attribute: string;
    rarity: Rarity;
    level: number;
    // A shard that can't be syphoned has a maxLevel of 0.
    maxLevel: number;
  }[];
  unlocked: number;
  maxed: number;
  // total counts the attributes with levels.
  total: number;
  owned: number;
}

type AttributeShard = (typeof ATTRIBUTE_SHARDS.shards)[number];

export function getAttributeLevel(
  { attribute, rarity, unconsumable }: AttributeShard,
  member: APIData
) {
  if (unconsumable) return 0;

  const levels = ATTRIBUTE_SHARDS.levels[rarity];
  const syphoned = member.attributes?.stacks?.[attribute] ?? 0;
  return getLevel(syphoned, levels, levels.length).level;
}

export function getAttributes(member: APIData): AttributesSection {
  const shards: APIData[] = member.shards?.owned ?? [];
  const owned = new Map<string, number>(
    shards.map(({ type, amount_owned }) => [type, amount_owned ?? 0])
  );

  const attributes = ATTRIBUTE_SHARDS.shards.map((shard) => {
    const { id, attributeName, rarity, unconsumable } = shard;
    return {
      id,
      attribute: attributeName,
      rarity,
      level: getAttributeLevel(shard, member),
      maxLevel: unconsumable ? 0 : ATTRIBUTE_SHARDS.levels[rarity].length,
    };
  });

  const leveled = attributes.filter(({ maxLevel }) => maxLevel > 0);
  return {
    attributes,
    unlocked: leveled.filter(({ level }) => level > 0).length,
    maxed: leveled.filter(({ level, maxLevel }) => level === maxLevel).length,
    total: leveled.length,
    owned: add(...attributes.map(({ id }) => owned.get(id) ?? 0)),
  };
}
