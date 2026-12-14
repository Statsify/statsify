/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { GARDEN } from "#data";
import type { ItemTexture, ItemsResource, Level } from "#types";
import { getLevel } from "#leveling";
import { prettify, type APIData } from "@statsify/util";
import { describeItem } from "#textures";

// The order the composter menu lists its upgrades in.
const COMPOSTER_UPGRADES = [
  "speed",
  "multi_drop",
  "fuel_cap",
  "organic_matter_cap",
  "cost_reduction",
] as const;

export interface GardenSection {
  copper: number;
  greenhouse: { discovered: number; analyzed: number };
  garden: GardenView | null;
}

interface GardenView {
  level: Level;
  plots: { unlocked: number; total: number };
  crops: GardenCrop[];
  composter: { id: string; name: string; level: number; maxLevel: number }[];
  visitors: { unique: number; served: number };
}

interface GardenCrop {
  id: string;
  name: string;
  texture?: ItemTexture;
  milestone: Level;
  upgrade: { level: number; maxLevel: number };
}

export function getGarden(
  member: APIData,
  garden: APIData | null | undefined,
  items: ItemsResource
): GardenSection {
  const player = member.garden_player_data;
  const analyzed = new Set(player?.analyzed_greenhouse_crops);

  // The list also holds plants that aren't mutations, like a Dead Plant.
  const discovered: string[] = player?.discovered_greenhouse_crops ?? [];
  const mutations = discovered.filter(
    (id) => items.items[id.toUpperCase()]?.category === "MUTATION"
  );

  return {
    copper: player?.copper ?? 0,
    greenhouse: {
      discovered: mutations.length,
      analyzed: mutations.filter((id) => analyzed.has(id)).length,
    },
    garden: garden ? toGardenView(garden, items) : null,
  };
}

function toGardenView(garden: APIData, items: ItemsResource): GardenView {
  const commissions = garden.commission_data;

  return {
    level: getLevel(garden.garden_experience ?? 0, GARDEN.garden_exp, GARDEN.garden_exp.length),
    plots: {
      unlocked: garden.unlocked_plots_ids?.length ?? 0,
      total: GARDEN.plots.length,
    },
    crops: Object.entries(GARDEN.crop_milestones)
      .map(([id, tiers]) => {
        const collected = garden.resources_collected?.[id] ?? 0;
        return {
          id,
          ...describeItem(items, id),
          milestone: getLevel(collected, tiers, tiers.length),
          upgrade: {
            level: garden.crop_upgrade_levels?.[id] ?? 0,
            maxLevel: GARDEN.crop_upgrades,
          },
        };
      })
      .toSorted((a, b) => a.name.localeCompare(b.name)),
    composter: COMPOSTER_UPGRADES.map((id) => ({
      id,
      name: id === "speed" ? "Composter Speed" : prettify(id),
      level: garden.composter_data?.upgrades?.[id] ?? 0,
      maxLevel: GARDEN.composter_upgrades[id],
    })),
    visitors: {
      unique: commissions?.unique_npcs_served ?? 0,
      served: commissions?.total_completed ?? 0,
    },
  };
}
