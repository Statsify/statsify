/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { add } from "@statsify/math";
import { countTiersReached } from "#leveling";
import { getCoopMembers } from "../profiles.ts";
import { resourceTexture } from "#textures";
import type { ItemTexture, ItemsResource } from "#types";
import type { APIData } from "@statsify/util";

export interface MinionsSection {
  minions: {
    id: string;
    name: string;
    texture?: ItemTexture;
    tiers: number[];
    maxTier: number;
  }[];
  // unique counts each tier crafted once.
  unique: number;
  // next is the unique crafts the next slot needs.
  slots: { total: number; next?: number };
}

type ResourceItem = ItemsResource["items"][string];

const BASE_SLOTS = 5;

// No data source has the wiki's table of unique crafts that each add a slot.
const SLOT_CRAFTS = [
  5, 15, 30, 50, 75, 100, 125, 150, 175, 200, 225, 250, 275, 300, 350, 400, 450, 500, 550, 600, 650,
  700,
];

function getCraftedSlots(unique: number) {
  const reached = countTiersReached(unique, SLOT_CRAFTS);
  return { slots: BASE_SLOTS + reached, next: SLOT_CRAFTS[reached] };
}

// A craft reads like "WHEAT_11".
const parseCraft = (craft: string) => {
  const match = /^(.+)_(\d+)$/.exec(craft);
  return match ? { type: match[1], tier: Number(match[2]) } : undefined;
};

export function getMinions(profile: APIData, items: ItemsResource): MinionsSection {
  const minions = new Map<string, { tier1?: ResourceItem; maxTier: number }>();
  for (const item of Object.values(items.items)) {
    if (!item.generator || item.generatorTier === undefined) continue;
    const minion = minions.get(item.generator) ?? { maxTier: 0 };
    if (item.generatorTier === 1) minion.tier1 = item;
    minion.maxTier = Math.max(minion.maxTier, item.generatorTier);
    minions.set(item.generator, minion);
  }

  const crafted = new Map<string, Set<number>>();
  for (const [, member] of getCoopMembers(profile)) {
    const own = new Set<string>(member.player_data?.crafted_generators);
    for (const craft of own) {
      const parsed = parseCraft(craft);
      if (!parsed || !minions.has(parsed.type)) continue;
      const tiers = crafted.get(parsed.type) ?? new Set();
      crafted.set(parsed.type, tiers.add(parsed.tier));
    }
  }

  const views: MinionsSection["minions"] = [];
  for (const [id, { tier1, maxTier }] of minions) {
    if (!tier1) continue;
    views.push({
      id,
      // "Wheat Minion I"
      name: tier1.name.replace(/ [IVXL]+$/, ""),
      texture: resourceTexture(tier1),
      tiers: [...(crafted.get(id) ?? [])].toSorted((a, b) => a - b),
      maxTier,
    });
  }

  const unique = add(...views.map(({ tiers }) => tiers.length));
  const { slots, next } = getCraftedSlots(unique);
  const upgrades: APIData[] = profile.community_upgrades?.upgrade_states ?? [];
  const community = Math.max(
    0,
    ...upgrades.filter(({ upgrade }) => upgrade === "minion_slots").map(({ tier }) => tier)
  );

  return {
    minions: views.toSorted((a, b) => a.name.localeCompare(b.name)),
    unique,
    slots: { total: slots + community, next },
  };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getCraftedSlots", () => {
    it("should add a slot at each of the table's unique crafts", () => {
      expect(getCraftedSlots(0)).toEqual({ slots: 5, next: 5 });
      expect(getCraftedSlots(4)).toEqual({ slots: 5, next: 5 });
      expect(getCraftedSlots(5)).toEqual({ slots: 6, next: 15 });
      expect(getCraftedSlots(699)).toEqual({ slots: 26, next: 700 });
      expect(getCraftedSlots(719)).toEqual({ slots: 27, next: undefined });
    });
  });
}
