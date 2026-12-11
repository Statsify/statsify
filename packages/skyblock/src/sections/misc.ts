/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AUCTION_KEYS, AUCTION_STATS, type AuctionStat } from "#types";
import type { APIData } from "@statsify/util";

export interface MiscSection {
  kills: number;
  deaths: number;
  topKills: { id: string; count: number }[];
  topDeaths: { id: string; count: number }[];
  highestCriticalDamage?: number;
  auctions: Record<AuctionStat, number>;
  gifts: { given: number };
}

const TOP_COUNT_LIMIT = 20;

const getTopCounts = (counts: Record<string, number> = {}) =>
  Object.entries(counts)
    // Hypixel counts what it can't name under "unknown".
    .filter(([id]) => id !== "total" && id !== "unknown")
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, TOP_COUNT_LIMIT)
    .map(([id, count]) => ({ id, count }));

export function getMisc(member: APIData): MiscSection {
  const stats = member.player_stats ?? {};
  const auctions = stats.auctions ?? {};

  return {
    kills: stats.kills?.total ?? 0,
    deaths: stats.deaths?.total ?? 0,
    topKills: getTopCounts(stats.kills),
    topDeaths: getTopCounts(stats.deaths),
    highestCriticalDamage: stats.highest_critical_damage,
    auctions: Object.fromEntries(
      AUCTION_STATS.map((stat) => [stat, auctions[AUCTION_KEYS[stat]] ?? 0])
    ) as MiscSection["auctions"],
    gifts: { given: stats.gifts?.total_given ?? 0 },
  };
}
