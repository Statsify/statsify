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
import { getTreeNodes } from "./hotm.ts";
import type { Level, TreeNode } from "#types";
import type { APIData } from "@statsify/util";

export const WHISPERS = ["forest", "desert"] as const;

export type Whisper = (typeof WHISPERS)[number];

export interface HotfSection {
  level: Level;
  centerLevel: number;
  loadout: { selected: number; total: number };
  tokens: { spent: number };
  ability?: string;
  // Spent counts the selected loadout's only.
  whispers: Record<Whisper, { total: number; spent: number }>;
  nodes: TreeNode[];
}

export function getHotf(member: APIData): HotfSection | null {
  const tree = member.skill_tree;
  const xp = tree?.experience?.foraging;
  if (xp === undefined) return null;

  const slot = tree?.selected_skill_tree_slot?.foraging ?? 1;
  const suffix = slot === 1 ? "" : `_${slot}`;
  const nodes = tree?.nodes?.[`foraging${suffix}`] ?? {};
  // Hypixel creates all five loadouts at once, so one counts once it's used.
  const used = Object.entries<number>(tree?.tokens_spent ?? {}).filter(
    ([key, spent]) => /^forest(_\d+)?$/.test(key) && spent > 0
  );
  const loadouts = new Set([...used.map(([key]) => key), `forest${suffix}`]).size;

  const getWhispers = (type: Whisper) => {
    const pool = member.foraging_core?.whispers?.[type];
    const spending = pool?.[slot];
    return {
      total: pool?.total ?? 0,
      spent: add(spending?.spent ?? 0, spending?.spent_non_refundable ?? 0),
    };
  };

  return {
    level: getLevel(xp, LEVELING.HOTF, LEVELING.leveling_caps.HOTF),
    centerLevel: Number(nodes.center_of_the_forest ?? 0),
    loadout: { selected: slot, total: Math.max(slot, loadouts) },
    tokens: { spent: tree?.tokens_spent?.[`forest${suffix}`] ?? 0 },
    ability: tree?.selected_ability?.[`foraging${suffix}`],
    whispers: Object.fromEntries(
      WHISPERS.map((type) => [type, getWhispers(type)])
    ) as HotfSection["whispers"],
    nodes: getTreeNodes(HOTF_LAYOUT, nodes),
  };
}
