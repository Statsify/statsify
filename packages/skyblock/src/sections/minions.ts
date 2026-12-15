/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { countTiersReached } from "#leveling";
import { getCoopMembers } from "../profiles.ts";
import { getResourceTexture } from "#textures";
import type { ItemTexture, ItemsResource } from "#types";
import type { APIData } from "@statsify/util";

export interface MinionsSection {
  minions: {
    id: string;
    name: string;
    texture?: ItemTexture;
    tier: number;
    maxTier: number;
  }[];
  uniqueCrafts: number;
  slots: number;
  craftsToNextSlot?: number;
}

const BASE_SLOTS = 5;

// The wiki's Minion page gives the unique crafts that each add a slot.
const SLOT_CRAFTS = [
  5, 15, 30, 50, 75, 100, 125, 150, 175, 200, 225, 250, 275, 300, 350, 400, 450, 500, 550, 600, 650,
  700,
];

function getCraftedSlots(unique: number) {
  const reached = countTiersReached(unique, SLOT_CRAFTS);
  return { slots: BASE_SLOTS + reached, next: SLOT_CRAFTS[reached] };
}

export function getMinions(profile: APIData, items: ItemsResource): MinionsSection {
  const minions = new Map<string, { tier1?: ItemsResource["items"][string]; maxTier: number }>();
  for (const item of Object.values(items.items)) {
    if (!item.generator || item.generatorTier === undefined) continue;
    const minion = minions.get(item.generator) ?? { maxTier: 0 };
    if (item.generatorTier === 1) minion.tier1 = item;
    minion.maxTier = Math.max(minion.maxTier, item.generatorTier);
    minions.set(item.generator, minion);
  }

  const crafted = new Map<string, Set<number>>();
  for (const member of getCoopMembers(profile)) {
    for (const craft of member.player_data?.crafted_generators ?? []) {
      const [, type, tier] = /^(.+)_(\d+)$/.exec(craft) ?? [];
      if (!minions.has(type)) continue;
      crafted.set(type, (crafted.get(type) ?? new Set()).add(Number(tier)));
    }
  }

  const views: MinionsSection["minions"] = [];
  let uniqueCrafts = 0;
  for (const [id, { tier1, maxTier }] of minions) {
    const tiers = crafted.get(id);
    if (!tier1 || !tiers) continue;
    uniqueCrafts += tiers.size;
    views.push({
      id,
      name: tier1.name.replace(/ Minion [IVXL]+$/, ""),
      texture: getResourceTexture(tier1),
      tier: Math.max(...tiers),
      maxTier,
    });
  }

  const { slots, next } = getCraftedSlots(uniqueCrafts);
  const upgrades: APIData[] = profile.community_upgrades?.upgrade_states ?? [];
  const community = Math.max(
    0,
    ...upgrades.filter(({ upgrade }) => upgrade === "minion_slots").map(({ tier }) => tier)
  );

  return {
    minions: views.toSorted((a, b) => a.name.localeCompare(b.name)),
    uniqueCrafts,
    slots: slots + community,
    craftsToNextSlot: next === undefined ? undefined : next - uniqueCrafts,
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
