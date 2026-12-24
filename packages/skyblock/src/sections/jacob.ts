/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { describeItem } from "#textures";
import type { ItemTexture, ItemsResource } from "#types";
import type { APIData } from "@statsify/util";

const JACOB_BRACKETS = ["bronze", "silver", "gold", "platinum", "diamond"] as const;

export type JacobBracket = (typeof JACOB_BRACKETS)[number];

const GOLD_OR_BETTER = JACOB_BRACKETS.slice(JACOB_BRACKETS.indexOf("gold"));

// The wiki's Anita page gives 4 Farming Fortune per double_drops tier.
const FARMING_FORTUNE_PER_DOUBLE_DROPS = 4;

export interface JacobSection {
  // Medals count only the unspent ones.
  medals: { gold: number; silver: number; bronze: number };
  contests: number;
  uniqueGolds: number;
  crops: JacobCrop[];
  perks: { farmingFortune: number; farmingLevelCap: number };
}

export interface JacobCrop {
  id: string;
  name: string;
  texture?: ItemTexture;
  bracket?: JacobBracket;
  personalBest?: number;
}

// Hypixel's personal_bests leave out unclaimed contests and those before November 2023.
export function getContestBests(contests: APIData = {}) {
  const bests: Record<string, number> = {};

  for (const [key, { collected }] of Object.entries<APIData>(contests)) {
    // A key is the year, the date and the crop, like 524:9_24:INK_SACK:3.
    const crop = key.split(":").slice(2).join(":");
    bests[crop] = Math.max(bests[crop] ?? 0, collected);
  }

  return bests;
}

export function getJacob(member: APIData, items: ItemsResource): JacobSection | null {
  const jacob = member.jacobs_contest;
  const brackets = jacob?.unique_brackets ?? {};
  const bests = getContestBests(jacob?.contests);
  const cropIds = new Set([...Object.values<string[]>(brackets).flat(), ...Object.keys(bests)]);
  const contests = Object.keys(jacob?.contests ?? {}).length;

  // Hypixel sends an empty record before the member's first contest.
  if (!jacob || (contests === 0 && cropIds.size === 0)) return null;

  const crops = Array.from(cropIds, (id) => ({
    id,
    ...describeItem(items, id),
    bracket: JACOB_BRACKETS.findLast((bracket) => brackets[bracket]?.includes(id)),
    personalBest: bests[id],
  }));

  return {
    medals: {
      gold: jacob.medals_inv?.gold ?? 0,
      silver: jacob.medals_inv?.silver ?? 0,
      bronze: jacob.medals_inv?.bronze ?? 0,
    },
    contests,
    uniqueGolds: crops.filter(({ bracket }) => bracket && GOLD_OR_BETTER.includes(bracket)).length,
    crops: crops.toSorted((a, b) => a.name.localeCompare(b.name)),
    perks: {
      farmingFortune: FARMING_FORTUNE_PER_DOUBLE_DROPS * (jacob.perks?.double_drops ?? 0),
      farmingLevelCap: jacob.perks?.farming_level_cap ?? 0,
    },
  };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getContestBests", () => {
    it("should keep each crop's most collected", () => {
      expect(
        getContestBests({
          "523:2_11:WHEAT": { collected: 700 },
          "524:9_24:WHEAT": { collected: 300 },
          "524:9_24:INK_SACK:3": { collected: 500 },
        })
      ).toEqual({ WHEAT: 700, "INK_SACK:3": 500 });
    });
  });
}
