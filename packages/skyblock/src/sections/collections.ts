/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { COLLECTIONS } from "#data";
import { add } from "@statsify/math";
import { countTiersReached } from "#leveling";
import { getCoopMembers } from "../profiles.ts";
import { getResourceTexture } from "#textures";
import { type ItemTexture, type ItemsResource, KUUDRA_TIERS } from "#types";
import type { APIData } from "@statsify/util";

export const COLLECTION_CATEGORIES = COLLECTIONS.map(({ id }) => id);

type Collection = (typeof COLLECTIONS)[number]["items"][number];

export interface CollectionsSection {
  categories: { id: string; items: CollectionView[] }[];
  maxed: number;
  total: number;
  memberHidden: boolean;
  bossCollections: number;
}

export interface CollectionView {
  id: string;
  name: string;
  texture?: ItemTexture;
  // The amount is missing with the Collections API off.
  amount?: number;
  tier: number;
  maxTier: number;
}

const BOSS_FLOORS = ["1", "2", "3", "4", "5", "6", "7"];

function countBossCollections(member: APIData) {
  const types = member.dungeons?.dungeon_types;
  const kuudra = member.nether_island_player_data?.kuudra_completed_tiers ?? {};

  const floors = BOSS_FLOORS.filter(
    (floor) =>
      (types?.catacombs?.tier_completions?.[floor] ?? 0) > 0 ||
      (types?.master_catacombs?.tier_completions?.[floor] ?? 0) > 0
  );
  const kuudraStarted = KUUDRA_TIERS.some((tier) => (kuudra[tier] ?? 0) > 0);

  return floors.length + Number(kuudraStarted);
}

// Each entry is "<collection>_<tier>", and one found at no tier yet is -1.
function getUnlockedTiers(unlocked: string[]) {
  const tiers = new Map<string, number>();

  for (const entry of unlocked) {
    const split = entry.lastIndexOf("_");
    const id = entry.slice(0, split);
    const tier = Number(entry.slice(split + 1));
    tiers.set(id, Math.max(tiers.get(id) ?? 0, tier));
  }

  return tiers;
}

export function getCollections(
  profile: APIData,
  member: APIData,
  items: ItemsResource
): CollectionsSection | null {
  const unlocked = member.player_data?.unlocked_coll_tiers;

  if (!member.collection && !unlocked) return null;

  const members = getCoopMembers(profile);
  const counted = members.filter((other) => other.collection);
  // The API still sends the unlocked tiers of a member whose Collections API is off.
  const memberHidden = members.some(
    ({ collection, player_data }) => !collection && player_data?.unlocked_coll_tiers?.length > 0
  );
  // A hidden member can leave the sum under a tier already unlocked.
  const reached = getUnlockedTiers(memberHidden ? (unlocked ?? []) : []);

  const getView = ({ id, name, tiers }: Collection): CollectionView => {
    const item = items.items[id];
    const texture = item && getResourceTexture(item);
    // Unlocked tiers can go past the resource's last one (Redstone 16 of 9).
    const unlockedTier = Math.min(reached.get(id) ?? 0, tiers.length);

    // With the Collections API off, only the unlocked tiers come.
    if (!member.collection) {
      return { id, name, texture, tier: unlockedTier, maxTier: tiers.length };
    }

    const amount = add(...counted.map((other) => other.collection[id]));
    const tier = Math.max(countTiersReached(amount, tiers), unlockedTier);

    return { id, name, texture, amount, tier, maxTier: tiers.length };
  };

  const categories = COLLECTIONS.map(({ id, items }) => ({ id, items: items.map(getView) }));

  const all = categories.flatMap(({ items }) => items);

  return {
    categories,
    maxed: all.filter(({ tier, maxTier }) => tier === maxTier).length,
    total: all.length,
    memberHidden,
    bossCollections: countBossCollections(member),
  };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getUnlockedTiers", () => {
    it("should keep each collection's highest tier", () => {
      expect(
        getUnlockedTiers(["BONE_-1", "INK_SACK:3_2", "INK_SACK:3_9", "INK_SACK:3_8", "MUTTON_1"])
      ).toEqual(
        new Map([
          ["BONE", 0],
          ["INK_SACK:3", 9],
          ["MUTTON", 1],
        ])
      );
    });
  });
}
