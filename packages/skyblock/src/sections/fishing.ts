/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { BESTIARY, TROPHY_FISH } from "#data";
import { add } from "@statsify/math";
import { getTrophyFishTexture } from "#textures";
import { prettify, type APIData } from "@statsify/util";
import { toRecord, type ItemTexture } from "#types";

// Hypixel keeps only each tier's first catch, as a TROPHY_<FROG>_<TIER> task.
const TROPHY_FROGS = [
  "COMMON_FROG",
  "WETLANDS_FROG",
  "BULLFROG",
  "REALITY_HOPPER",
  "BLESSED_FROG",
  "CAVE_FROG",
  "HIGHLANDS_FROG",
  "SEA_FROG",
  "TREE_FROG",
  "LEAP_FROG",
  "EXPLODING_FROG",
  "PUDDLE_JUMPER",
] as const;

export const TROPHY_TIERS = ["bronze", "silver", "gold", "diamond"] as const;

type TrophyTier = (typeof TROPHY_TIERS)[number];

const TROPHY_HUNTER_RANKS = ["novice", "adept", "expert", "master"] as const;

export type TrophyHunterRank = (typeof TROPHY_HUNTER_RANKS)[number];

// NEU lists these sea creatures on their island's page, not under Fishing.
const ISLAND_SEA_CREATURES: Record<string, string[]> = {
  "Lotus Atoll": [
    "Atoll Croaker",
    "Drowned Captain",
    "Frog Prince",
    "Lotus Guardian",
    "Puddle Jumper",
    "gorF",
  ],
  "Moonglade Marsh": [
    "Bogged",
    "Ent",
    "Nessie",
    "Stridersurfer",
    "Tadgang",
    "The Loch Emperor",
    "Wetwing",
  ],
  "Torrhus Canyon": ["Brineling", "Giant Isopod", "Haggard", "Silkbreeze", "Sprawl", "Torrid"],
};

const SEA_CREATURES = BESTIARY.pages.flatMap(({ category, name, families }) =>
  category === "Fishing"
    ? families
    : families.filter((family) => ISLAND_SEA_CREATURES[name]?.includes(family.name))
);

export interface FishingSection {
  trophyFish: TrophyFish[];
  trophyFishCaught: number;
  trophyFrogs: TrophyFrog[];
  // Some saves with frogs caught don't have this count.
  trophyFrogsCaught?: number;
  itemsFished: Record<"total" | "normal" | "treasure" | "largeTreasure" | "outstanding", number>;
  seaCreatureKills: number;
  seaCreatures: { name: string; kills: number }[];
  trophyHunter?: TrophyHunterRank;
}

export interface TrophyFish {
  id: string;
  name: string;
  tiers: Record<TrophyTier, number>;
  // The texture is the best tier caught, or bronze.
  texture: ItemTexture;
}

interface TrophyFrog {
  id: string;
  name: string;
  tiers: Record<TrophyTier, boolean>;
}

// Odger's rewards list the ranks claimed from 1, and a stray 99 isn't one.
function getTrophyHunter(rewards: number[] = []) {
  const ranks = rewards.filter((rank) => rank <= TROPHY_HUNTER_RANKS.length);
  return TROPHY_HUNTER_RANKS[Math.max(0, ...ranks) - 1];
}

function getSeaCreatures(member: APIData) {
  const kills = member.bestiary?.kills ?? {};
  const seaCreatures: FishingSection["seaCreatures"] = [];

  for (const { name, ids } of SEA_CREATURES) {
    const killed = add(...ids.map((id) => kills[id]));
    if (killed > 0) seaCreatures.push({ name, kills: killed });
  }

  return seaCreatures.toSorted((a, b) => b.kills - a.kills);
}

export function getFishing(member: APIData): FishingSection | null {
  const trophy = member.trophy_fish ?? {};
  const caught = (key: string): number => trophy[key] ?? 0;
  const fished = member.player_stats?.items_fished ?? {};
  const totalFished = fished.total ?? 0;

  const tasks = new Set(member.leveling?.completed_tasks);
  const seaCreatures = getSeaCreatures(member);

  // Hypixel can send both with every count at 0.
  if (totalFished === 0 && caught("total_caught") === 0 && seaCreatures.length === 0) return null;

  return {
    trophyFish: Object.entries(TROPHY_FISH).map(([id, name]) => {
      const tiers = toRecord(TROPHY_TIERS, (tier) => caught(`${id.toLowerCase()}_${tier}`));
      const best = TROPHY_TIERS.findLast((tier) => tiers[tier] > 0) ?? TROPHY_TIERS[0];

      return { id, name, tiers, texture: getTrophyFishTexture(id, best) };
    }),
    trophyFishCaught: caught("total_caught"),
    trophyFrogs: TROPHY_FROGS.map((id) => ({
      id,
      name: prettify(id),
      tiers: toRecord(TROPHY_TIERS, (tier) => tasks.has(`TROPHY_${id}_${tier.toUpperCase()}`)),
    })),
    trophyFrogsCaught: fished.trophy_frog,
    itemsFished: {
      total: totalFished,
      normal: fished.normal ?? 0,
      treasure: fished.treasure ?? 0,
      largeTreasure: fished.large_treasure ?? 0,
      outstanding: fished.outstanding ?? 0,
    },
    seaCreatureKills: add(...seaCreatures.map(({ kills }) => kills)),
    seaCreatures,
    trophyHunter: getTrophyHunter(member.trophy_fish?.rewards),
  };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getTrophyHunter", () => {
    it("should take the highest rank claimed", () => {
      expect(getTrophyHunter([1])).toBe("novice");
      expect(getTrophyHunter([2, 1])).toBe("adept");
      expect(getTrophyHunter([1, 2, 3, 99, 4])).toBe("master");
    });

    it("should skip a member with no rank claimed", () => {
      expect(getTrophyHunter()).toBeUndefined();
      expect(getTrophyHunter([])).toBeUndefined();
    });
  });
}
