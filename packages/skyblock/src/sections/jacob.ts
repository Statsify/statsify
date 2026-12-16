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

interface JacobCrop {
  id: string;
  name: string;
  texture?: ItemTexture;
  bracket?: JacobBracket;
  personalBest?: number;
}

export function getJacob(member: APIData, items: ItemsResource): JacobSection | null {
  const jacob = member.jacobs_contest;
  const brackets: Record<string, string[]> = jacob?.unique_brackets ?? {};
  const bests: Record<string, number> = jacob?.personal_bests ?? {};
  const crops = new Set([...Object.values(brackets).flat(), ...Object.keys(bests)]);
  const contests = Object.keys(jacob?.contests ?? {}).length;

  // Hypixel sends an empty record before the member's first contest.
  if (!jacob || (contests === 0 && crops.size === 0)) return null;

  const cropViews = [...crops]
    .map((id) => ({
      id,
      ...describeItem(items, id),
      bracket: JACOB_BRACKETS.findLast((bracket) => brackets[bracket]?.includes(id)),
      personalBest: bests[id],
    }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
  const gold = JACOB_BRACKETS.indexOf("gold");

  return {
    medals: {
      gold: jacob.medals_inv?.gold ?? 0,
      silver: jacob.medals_inv?.silver ?? 0,
      bronze: jacob.medals_inv?.bronze ?? 0,
    },
    contests,
    uniqueGolds: cropViews.filter(
      ({ bracket }) => bracket && JACOB_BRACKETS.indexOf(bracket) >= gold
    ).length,
    crops: cropViews,
    perks: {
      farmingFortune: FARMING_FORTUNE_PER_DOUBLE_DROPS * (jacob.perks?.double_drops ?? 0),
      farmingLevelCap: jacob.perks?.farming_level_cap ?? 0,
    },
  };
}
