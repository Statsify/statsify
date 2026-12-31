/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type APIData, prettify } from "@statsify/util";
import { BESTIARY } from "#data";
import { add } from "@statsify/math";

export interface MiscSection {
  kills: number;
  deaths: number;
  topKills: MobCount[];
  topDeaths: MobCount[];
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

interface MobCount {
  name: string;
  count: number;
}

interface Dragons {
  summoned: number;
  eyesPlaced: number;
  fastestKill?: number;
  mostDamage?: number;
}

const TOP_MOB_LIMIT = 3;
const MASTER_MODE_PREFIX = "master_";

const MOB_NAMES: Record<string, string> = {};

for (const { name, ids } of BESTIARY.pages.flatMap(({ families }) => families)) {
  for (const id of ids) MOB_NAMES[id.replace(/_\d+$/, "")] ??= name;
}

const getMobName = (id: string) =>
  id.startsWith(MASTER_MODE_PREFIX) ? prettify(id) : (MOB_NAMES[id] ?? prettify(id));

function getTopMobs(counts: APIData = {}): MobCount[] {
  const mobs: Record<string, number> = {};

  for (const [id, count] of Object.entries<number>(counts)) {
    // Hypixel counts what it can't name under "unknown".
    if (id === "total" || id === "unknown") continue;

    const name = getMobName(id);
    mobs[name] = add(mobs[name], count);
  }

  return Object.entries(mobs)
    .map(([name, count]) => ({ name, count }))
    .toSorted((a, b) => b.count - a.count)
    .slice(0, TOP_MOB_LIMIT);
}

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
    topKills: getTopMobs(stats.kills),
    topDeaths: getTopMobs(stats.deaths),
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
