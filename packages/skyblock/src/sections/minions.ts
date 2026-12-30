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

// The wiki's Minions page lists these up to 700 and a limit of 33 slots that needs one more step.
const SLOT_CRAFTS = [
  5, 15, 30, 50, 75, 100, 125, 150, 175, 200, 225, 250, 275, 300, 350, 400, 450, 500, 550, 600, 650,
  700, 750,
];

function getCraftedSlots(unique: number) {
  const reached = countTiersReached(unique, SLOT_CRAFTS);
  return { slots: BASE_SLOTS + reached, next: SLOT_CRAFTS[reached] };
}

interface MinionType {
  tier1?: ItemsResource["items"][string];
  maxTier: number;
}

function getMinionTypes(items: ItemsResource) {
  const types = new Map<string, MinionType>();

  for (const item of Object.values(items.items)) {
    if (!item.generator || item.generatorTier === undefined) continue;

    const type = types.get(item.generator) ?? { maxTier: 0 };

    if (item.generatorTier === 1) type.tier1 = item;

    type.maxTier = Math.max(type.maxTier, item.generatorTier);
    types.set(item.generator, type);
  }

  return types;
}

// Members who haven't joined since 0.28 still have the old id.
const RENAMED_MINIONS: Record<string, string> = { FISHING: "COD" };

function getCraftedTiers(profile: APIData) {
  const crafted = new Map<string, Set<number>>();

  for (const member of getCoopMembers(profile)) {
    for (const craft of member.player_data?.crafted_generators ?? []) {
      const match = /^(.+)_(\d+)$/.exec(craft);

      if (!match) continue;

      const [, craftedId, tier] = match;
      const id = RENAMED_MINIONS[craftedId] ?? craftedId;
      const tiers = crafted.get(id) ?? new Set();

      crafted.set(id, tiers.add(Number(tier)));
    }
  }

  return crafted;
}

function getCommunitySlots(profile: APIData): number {
  const upgrades: APIData[] = profile.community_upgrades?.upgrade_states ?? [];
  const slotUpgrades = upgrades.filter(({ upgrade }) => upgrade === "minion_slots");

  return Math.max(0, ...slotUpgrades.map(({ tier }) => tier));
}

export function getMinions(profile: APIData, items: ItemsResource): MinionsSection {
  const crafted = getCraftedTiers(profile);
  const minions: MinionsSection["minions"] = [];
  let uniqueCrafts = 0;

  for (const [id, { tier1, maxTier }] of getMinionTypes(items)) {
    const tiers = crafted.get(id);

    if (!tier1 || !tiers) continue;

    uniqueCrafts += tiers.size;

    minions.push({
      id,
      name: tier1.name.replace(/ Minion [IVXL]+$/, ""),
      texture: getResourceTexture(tier1),
      tier: Math.max(...tiers),
      maxTier,
    });
  }

  const { slots, next } = getCraftedSlots(uniqueCrafts);

  return {
    minions: minions.toSorted((a, b) => a.name.localeCompare(b.name)),
    uniqueCrafts,
    slots: slots + getCommunitySlots(profile),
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
      expect(getCraftedSlots(749)).toEqual({ slots: 27, next: 750 });
      expect(getCraftedSlots(798)).toEqual({ slots: 28, next: undefined });
    });
  });
}
