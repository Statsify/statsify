/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Color } from "@statsify/schemas";
import type { TreeNode } from "@statsify/skyblock";

const TREE_WIDTH = 7;
const PERK_SIZE = 14;

const LOCKED_COLOR = new Color("§8").hex;
const DISABLED_COLOR = new Color("§c").hex;
const MAXED_COLOR = new Color("§a").hex;
const LEVELING_COLOR = new Color("§e").hex;

function getPerkColor({ level, maxLevel, enabled }: TreeNode) {
  if (level === 0) return LOCKED_COLOR;
  if (!enabled) return DISABLED_COLOR;
  return level === maxLevel ? MAXED_COLOR : LEVELING_COLOR;
}

export const PerkTree = ({ nodes }: { nodes: TreeNode[] }) => {
  const nodesByPosition = new Map(nodes.map((node) => [`${node.x},${node.y}`, node]));
  const height = Math.max(...nodes.map(({ y }) => y)) + 1;

  return (
    <div direction="column" margin={{ top: 8, bottom: 8, left: 6, right: 6 }}>
      {Array.from({ length: height }, (_, y) => (
        <div>
          {Array.from({ length: TREE_WIDTH }, (_, x) => {
            const node = nodesByPosition.get(`${x},${y}`);
            if (!node) {
              return <div width={PERK_SIZE} height={PERK_SIZE} margin={1} />;
            }

            return (
              <box
                width={PERK_SIZE}
                height={PERK_SIZE}
                color={getPerkColor(node)}
                padding={0}
                margin={1}
                border={{
                  topLeft: 0,
                  topRight: 0,
                  bottomLeft: 0,
                  bottomRight: 0,
                }}
                shadowDistance={0}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
};
