/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { BESTIARY } from "#data";
import { add } from "@statsify/math";
import { prettify, type APIData } from "@statsify/util";

export interface MiscSection {
  kills: number;
  deaths: number;
  topKills: { name: string; count: number }[];
  topDeaths: { name: string; count: number }[];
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
}

const TOP_COUNT_LIMIT = 3;

const FAMILIES = BESTIARY.pages.flatMap(({ families }) => families);

// player_stats drops the level from a kill id.
const toMobId = (id: string) => id.replace(/_\d+$/, "");
const BESTIARY_MOBS = new Set(FAMILIES.flatMap(({ ids }) => ids.map(toMobId)));

function getTopCounts(bestiary: APIData | undefined, counts: Record<string, number> = {}) {
  const tracked = bestiary !== undefined && Object.keys(bestiary).length > 0;
  // Two families on different pages share a name.
  const byName = new Map<string, number>();
  const addCount = (name: string, amount: number) =>
    byName.set(name, (byName.get(name) ?? 0) + amount);

  if (tracked) {
    for (const { name, ids } of FAMILIES) {
      addCount(name, add(...ids.map((id) => Number(bestiary[id] ?? 0))));
    }
  }

  for (const [id, amount] of Object.entries(counts)) {
    // Hypixel counts what it can't name under "unknown".
    if (id === "total" || id === "unknown") continue;
    if (tracked && BESTIARY_MOBS.has(toMobId(id))) continue;
    addCount(prettify(id), amount);
  }

  return [...byName]
    .filter(([, amount]) => amount > 0)
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, TOP_COUNT_LIMIT)
    .map(([name, count]) => ({ name, count }));
}

export function getMisc(member: APIData): MiscSection {
  const stats = member.player_stats ?? {};
  const auctions = stats.auctions ?? {};

  return {
    kills: stats.kills?.total ?? 0,
    deaths: stats.deaths?.total ?? 0,
    topKills: getTopCounts(member.bestiary?.kills, stats.kills),
    topDeaths: getTopCounts(member.bestiary?.deaths, stats.deaths),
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
  };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getTopCounts", () => {
    it("should name bestiary families from the bestiary and the rest from player_stats", () => {
      const bestiary = {
        zealot_enderman_55: 30,
        zealot_bruiser_100: 10,
        unburried_zombie_30: 4,
        unburried_zombie_60: 1,
        enderman_1: 3,
        enderman_50: 2,
      };
      const stats = {
        total: 999,
        zealot_enderman: 38,
        unburried_zombie: 5,
        enderman: 5,
        void: 7,
      };

      expect(getTopCounts(bestiary, stats)).toEqual([
        { name: "Zealot", count: 40 },
        { name: "Void", count: 7 },
        { name: "Enderman", count: 5 },
      ]);
    });

    it("should read player_stats alone without a bestiary", () => {
      expect(getTopCounts(undefined, { enderman: 5, void: 7 })).toEqual([
        { name: "Void", count: 7 },
        { name: "Enderman", count: 5 },
      ]);
    });
  });
}
