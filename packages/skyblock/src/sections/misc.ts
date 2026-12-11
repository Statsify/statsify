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
import { resourceTexture } from "#textures";
import {
  AUCTION_KEYS,
  AUCTION_STATS,
  type AuctionStat,
  type ItemTexture,
  type ItemsResource,
} from "#types";

export interface MiscSection {
  kills: number;
  deaths: number;
  topKills: { name: string; count: number }[];
  topDeaths: { name: string; count: number }[];
  highestCriticalDamage?: number;
  auctions: Record<AuctionStat, number>;
  gifts: { given: number };
  dragons: Dragons;
  consumables: Consumable[];
}

interface Dragons {
  summoned: number;
  eyesPlaced: number;
  // The fastest kill is in milliseconds.
  fastestKill?: number;
  mostDamage?: number;
}

interface Consumable {
  id: string;
  name: string;
  texture?: ItemTexture;
  used: number;
  max: number;
}

const TOP_COUNT_LIMIT = 20;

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

// The wiki gives how many of each the game takes.
const CONSUMABLES: {
  id: string;
  max: number;
  getUsed: (member: APIData) => number | undefined;
}[] = [
  {
    id: "METAPHYSICAL_SERUM",
    max: 3,
    getUsed: (member) => member.experimentation?.serums_drank,
  },
  {
    id: "REAPER_PEPPER",
    max: 5,
    getUsed: (member) => member.player_data?.reaper_peppers_eaten,
  },
  {
    id: "WRIGGLING_LARVA",
    max: 5,
    getUsed: (member) => member.garden_player_data?.larva_consumed,
  },
  {
    id: "REFINED_DARK_CACAO_TRUFFLE",
    max: 5,
    getUsed: (member) => member.events?.easter?.refined_dark_cacao_truffles,
  },
  {
    id: "REFINED_BOTTLE_OF_JYRRE",
    max: 5,
    getUsed: (member) => member.winter_player_data?.refined_jyrre_uses,
  },
  {
    id: "BEE_SALIVA",
    max: 5,
    getUsed: (member) => member.player_data?.bee_saliva_eaten,
  },
  {
    id: "ISOPOD_HUSK",
    max: 5,
    getUsed: (member) => member.player_data?.isopod_husks_eaten,
  },
  {
    id: "MCGRUBBER_BURGER",
    max: 5,
    getUsed: (member) => member.rift?.castle?.grubber_stacks,
  },
];

function getDragons(member: APIData): Dragons {
  const fight = member.player_stats?.end_island?.dragon_fight;
  return {
    summoned: fight?.amount_summoned?.total ?? 0,
    eyesPlaced: fight?.summoning_eyes_contributed?.total ?? 0,
    fastestKill: fight?.fastest_kill?.best,
    mostDamage: fight?.most_damage?.best,
  };
}

function getConsumables(member: APIData, items: ItemsResource): Consumable[] {
  return CONSUMABLES.map(({ id, max, getUsed }) => {
    const resource = items.items[id];
    return {
      id,
      name: resource?.name ?? prettify(id),
      texture: resource && resourceTexture(resource),
      used: getUsed(member) ?? 0,
      max,
    };
  });
}

export function getMisc(member: APIData, items: ItemsResource): MiscSection {
  const stats = member.player_stats ?? {};
  const auctions = stats.auctions ?? {};

  return {
    kills: stats.kills?.total ?? 0,
    deaths: stats.deaths?.total ?? 0,
    topKills: getTopCounts(member.bestiary?.kills, stats.kills),
    topDeaths: getTopCounts(member.bestiary?.deaths, stats.deaths),
    highestCriticalDamage: stats.highest_critical_damage,
    auctions: Object.fromEntries(
      AUCTION_STATS.map((stat) => [stat, auctions[AUCTION_KEYS[stat]] ?? 0])
    ) as MiscSection["auctions"],
    gifts: { given: stats.gifts?.total_given ?? 0 },
    dragons: getDragons(member),
    consumables: getConsumables(member, items),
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
        { name: "Crypt Ghoul", count: 4 },
        { name: "Golden Ghoul", count: 1 },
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
