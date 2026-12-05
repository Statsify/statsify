/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { HOTM_LAYOUT, LEVELING } from "#data";
import { add } from "@statsify/math";
import { getLevel } from "#leveling";
import { POWDERS, type Level, type Powder, type TreeLayout, type TreeNode } from "#types";
import type { APIData } from "@statsify/util";

export interface HotmSection {
  level: Level;
  coreLevel: number;
  loadout: { selected: number; total: number };
  tokens: { spent: number; total: number };
  ability?: string;
  powder: Record<Powder, { total: number; spent: number }>;
  nodes: TreeNode[];
  crystals: { found: number; placed: number };
  nucleusRuns: number;
  glacite: { corpses: number; fossils: number; maxFossils: number; mineshafts: number };
}

export function getTreeNodes(
  layout: TreeLayout,
  nodes: Record<string, number | boolean>
): TreeNode[] {
  return Object.entries(layout).map(([id, { x, y, maxLevel }]) => {
    const level = Number(nodes[id] ?? 0);
    return {
      id,
      level,
      maxLevel,
      x,
      y,
      enabled: level > 0 && nodes[`toggle_${id}`] !== false,
    };
  });
}

// The wiki's Fossils page lists eight fossils.
const FOSSILS = 8;

const TOKENS_PER_TIER = [1, 2, 2, 2, 2, 2, 3, 2, 2, 2];
const TOKENS_PER_CORE_LEVEL = [0, 1, 1, 1, 1, 2, 2, 3, 3, 3, 5];

// A Crystal Nucleus run places each of these once.
const NUCLEUS_CRYSTALS = ["amber", "amethyst", "jade", "sapphire", "topaz"] as const;

export function getHotmLevel(member: APIData): Level {
  const xp = member.skill_tree?.experience?.mining ?? member.mining_core?.experience ?? 0;
  const maxLevel = LEVELING.leveling_caps.HOTM;
  // Tier 1 costs no XP, and a tree never unlocked at Rhys also reads 0 XP.
  const unlocked =
    xp > 0 ||
    member.mining_core?.received_free_tier === true ||
    member.objectives?.talk_to_rhys?.status === "COMPLETE";

  return unlocked
    ? getLevel(xp, LEVELING.HOTM, maxLevel)
    : { level: 0, maxLevel, xp, xpCurrent: 0, xpForNext: LEVELING.HOTM[0], progress: 0 };
}

export function getHotm(member: APIData): HotmSection {
  const tree = member.skill_tree;
  // Members from before loadouts keep their tree in mining_core.
  const core = member.mining_core ?? {};
  const slot = tree?.selected_skill_tree_slot?.mining ?? 1;
  const suffix = slot === 1 ? "" : `_${slot}`;
  const nodes = tree?.nodes?.[`mining${suffix}`] ?? core.nodes ?? {};

  const level = getHotmLevel(member);
  // The old mining_core tree calls it special_0.
  const coreLevel = Number(nodes.core_of_the_mountain ?? nodes.special_0 ?? 0);
  const loadouts = Object.keys(tree?.tokens_spent ?? {}).filter((key) =>
    /^mountain(_\d+)?$/.test(key)
  ).length;
  const crystals = Object.values<APIData>(core.crystals ?? {});
  const glacite = member.glacite_player_data;

  return {
    level,
    coreLevel,
    loadout: { selected: slot, total: Math.max(slot, loadouts) },
    tokens: {
      spent: tree?.tokens_spent?.[`mountain${suffix}`] ?? core.tokens_spent ?? 0,
      total: add(TOKENS_PER_CORE_LEVEL[coreLevel], ...TOKENS_PER_TIER.slice(0, level.level)),
    },
    ability: tree?.selected_ability?.[`mining${suffix}`] ?? core.selected_pickaxe_ability,
    // Resets keep the powder spent on Core of the Mountain, and Hypixel stores it apart.
    powder: Object.fromEntries(
      POWDERS.map((type) => [
        type,
        {
          total: core[`powder_${type}`] ?? 0,
          spent: add(
            core[`powder_spent_${type}${suffix}`] ?? 0,
            core[`powder_spent_non_refundable_${type}${suffix}`] ?? 0
          ),
        },
      ])
    ) as HotmSection["powder"],
    nodes: getTreeNodes(HOTM_LAYOUT, {
      ...nodes,
      core_of_the_mountain: coreLevel,
    }),
    crystals: {
      found: add(...crystals.map((crystal) => crystal.total_found ?? 0)),
      placed: add(...crystals.map((crystal) => crystal.total_placed ?? 0)),
    },
    // The NUCLEUS_RUNS completion stops counting at 50.
    nucleusRuns: Math.min(
      ...NUCLEUS_CRYSTALS.map((gem) => core.crystals?.[`${gem}_crystal`]?.total_placed ?? 0)
    ),
    glacite: {
      corpses: add(...Object.values<number>(glacite?.corpses_looted ?? {})),
      fossils: glacite?.fossils_donated?.length ?? 0,
      maxFossils: FOSSILS,
      mineshafts: glacite?.mineshafts_entered ?? 0,
    },
  };
}
