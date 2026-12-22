/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";

export interface MiscSection {
  kills: number;
  deaths: number;
  topKills: { id: string; count: number }[];
  topDeaths: { id: string; count: number }[];
  highestCriticalDamage?: number;
  auctions: {
    created: number;
    completed: number;
    won: number;
    bids: number;
    highestBid: number;
    goldSpent: number;
    goldEarned: number;
    fees: number;
  };
  giftsGiven: number;
  dragons: Dragons;
}

interface Dragons {
  summoned: number;
  eyesPlaced: number;
  fastestKill?: number;
  mostDamage?: number;
}

const TOP_COUNT_LIMIT = 3;

const getTopCounts = (counts: APIData = {}) => {
  // Hypixel counts what it can't name under "unknown".
  const named = Object.entries<number>(counts).filter(([id]) => id !== "total" && id !== "unknown");
  const top = named.toSorted((a, b) => b[1] - a[1]).slice(0, TOP_COUNT_LIMIT);

  return top.map(([id, count]) => ({ id, count }));
};

function getDragons(member: APIData): Dragons {
  const fight = member.player_stats?.end_island?.dragon_fight;
  return {
    summoned: fight?.amount_summoned?.total ?? 0,
    eyesPlaced: fight?.summoning_eyes_contributed?.total ?? 0,
    fastestKill: fight?.fastest_kill?.best,
    mostDamage: fight?.most_damage?.best,
  };
}

export function getMisc(member: APIData): MiscSection {
  const stats = member.player_stats ?? {};
  const auctions = stats.auctions ?? {};

  return {
    kills: stats.kills?.total ?? 0,
    deaths: stats.deaths?.total ?? 0,
    topKills: getTopCounts(stats.kills),
    topDeaths: getTopCounts(stats.deaths),
    highestCriticalDamage: stats.highest_critical_damage,
    auctions: {
      created: auctions.created ?? 0,
      completed: auctions.completed ?? 0,
      won: auctions.won ?? 0,
      bids: auctions.bids ?? 0,
      highestBid: auctions.highest_bid ?? 0,
      goldSpent: auctions.gold_spent ?? 0,
      goldEarned: auctions.gold_earned ?? 0,
      fees: auctions.fees ?? 0,
    },
    giftsGiven: stats.gifts?.total_given ?? 0,
    dragons: getDragons(member),
  };
}
