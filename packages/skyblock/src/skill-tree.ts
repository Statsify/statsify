/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { PlayerStat } from "#types";

export interface TreeNode {
  id: string;
  level: number;
  maxLevel: number;
  x: number;
  y: number;
  enabled: boolean;
}

export type TreeLayout = Record<
  string,
  {
    x: number;
    y: number;
    maxLevel: number;
    stats?: { id: PlayerStat; base: number; perLevel: number }[];
  }
>;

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
