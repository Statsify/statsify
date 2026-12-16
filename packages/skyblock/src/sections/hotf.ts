/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { HOTF_LAYOUT, LEVELING } from "#data";
import { add } from "@statsify/math";
import { getLevel } from "#leveling";
import { getTreeNodes, type TreeNode } from "../skill-tree.ts";
import type { Level } from "#types";
import type { APIData } from "@statsify/util";

export const WHISPERS = ["forest", "desert"] as const;

export type Whisper = (typeof WHISPERS)[number];

const TOKENS_PER_TIER = [1, 2, 2, 2, 2, 2, 2, 2];
const TOKENS_PER_CENTER_LEVEL = [0, 1, 1, 1, 1, 2];

export interface HotfSection {
  level: Level;
  centerLevel: number;
  loadout: { selected: number; total: number };
  tokens: { spent: number; total: number };
  ability?: string;
  // Spent counts the selected loadout's only.
  whispers: Record<Whisper, { total: number; spent: number }>;
  nodes: TreeNode[];
}

export function getHotf(member: APIData): HotfSection | null {
  const tree = member.skill_tree;
  const xp = tree?.experience?.foraging;
  if (xp === undefined) return null;

  const slot = tree.selected_skill_tree_slot?.foraging ?? 1;
  const suffix = slot === 1 ? "" : `_${slot}`;
  const nodes = tree.nodes?.[`foraging${suffix}`] ?? {};
  // Hypixel creates all five loadouts at once.
  const used = Object.entries<number>(tree.tokens_spent ?? {}).filter(
    ([key, spent]) => /^forest(_\d+)?$/.test(key) && spent > 0
  );
  const loadouts = new Set([...used.map(([key]) => key), `forest${suffix}`]).size;

  const level = getLevel(xp, LEVELING.HOTF, LEVELING.leveling_caps.HOTF);
  const centerLevel = Number(nodes.center_of_the_forest ?? 0);

  return {
    level,
    centerLevel,
    loadout: { selected: slot, total: Math.max(slot, loadouts) },
    tokens: {
      spent: tree.tokens_spent?.[`forest${suffix}`] ?? 0,
      total: add(TOKENS_PER_CENTER_LEVEL[centerLevel], ...TOKENS_PER_TIER.slice(0, level.level)),
    },
    ability: tree.selected_ability?.[`foraging${suffix}`],
    whispers: Object.fromEntries(
      WHISPERS.map((type) => {
        const pool = member.foraging_core?.whispers?.[type];
        const spent = add(pool?.[slot]?.spent, pool?.[slot]?.spent_non_refundable);
        return [type, { total: pool?.total ?? 0, spent }];
      })
    ) as HotfSection["whispers"],
    nodes: getTreeNodes(HOTF_LAYOUT, nodes),
  };
}
