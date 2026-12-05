/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AUCTION_KEYS, AUCTION_STATS, type MiscSection } from "#types";
import type { APIData } from "@statsify/util";

const TOP = 20;

const getTopCounts = (counts: Record<string, number> = {}) =>
  Object.entries(counts)
    .filter(([id]) => id !== "total")
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, TOP)
    .map(([id, count]) => ({ id, count }));

export function getMisc(member: APIData): MiscSection {
  const stats = member.player_stats ?? {};
  const auctions = stats.auctions ?? {};

  return {
    kills: stats.kills?.total ?? 0,
    deaths: stats.deaths?.total ?? 0,
    topKills: getTopCounts(stats.kills),
    topDeaths: getTopCounts(stats.deaths),
    highestDamage: stats.highest_damage,
    highestCriticalDamage: stats.highest_critical_damage,
    auctions: Object.fromEntries(
      AUCTION_STATS.map((stat) => [stat, auctions[AUCTION_KEYS[stat]] ?? 0])
    ) as MiscSection["auctions"],
    gifts: {
      given: stats.gifts?.total_given ?? 0,
      received: stats.gifts?.total_received ?? 0,
    },
    mythological: {
      kills: stats.mythos?.kills ?? 0,
      chains: stats.mythos?.burrows_chains_complete?.total ?? 0,
    },
    candy: stats.candy_collected?.total ?? 0,
    soulflow: member.item_data?.soulflow ?? 0,
  };
}
