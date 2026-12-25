/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { BESTIARY, TROPHY_FISH } from "#data";
import { add } from "@statsify/math";
import type { APIData } from "@statsify/util";
import { toRecord } from "#types";

export const TROPHY_TIERS = ["bronze", "silver", "gold", "diamond"] as const;

type TrophyTier = (typeof TROPHY_TIERS)[number];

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
  itemsFished: Record<"total" | "normal" | "treasure" | "largeTreasure" | "outstanding", number>;
  seaCreatureKills: number;
  seaCreatures: { name: string; kills: number }[];
}

export interface TrophyFish {
  id: string;
  name: string;
  tiers: Record<TrophyTier, number>;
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

  const seaCreatures = getSeaCreatures(member);

  // Hypixel can send both with every count at 0.
  if (totalFished === 0 && caught("total_caught") === 0 && seaCreatures.length === 0) return null;

  return {
    trophyFish: Object.entries(TROPHY_FISH).map(([id, name]) => ({
      id,
      name,
      tiers: toRecord(TROPHY_TIERS, (tier) => caught(`${id.toLowerCase()}_${tier}`)),
    })),
    trophyFishCaught: caught("total_caught"),
    itemsFished: {
      total: totalFished,
      normal: fished.normal ?? 0,
      treasure: fished.treasure ?? 0,
      largeTreasure: fished.large_treasure ?? 0,
      outstanding: fished.outstanding ?? 0,
    },
    seaCreatureKills: add(...seaCreatures.map(({ kills }) => kills)),
    seaCreatures,
  };
}
