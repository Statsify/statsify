/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Color } from "@statsify/schemas";
import type { LocalizeFunction } from "@statsify/discord";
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
  return level >= maxLevel ? MAXED_COLOR : LEVELING_COLOR;
}

const Perk = ({ node }: { node?: TreeNode }) => {
  if (!node) return <div width={PERK_SIZE} height={PERK_SIZE} margin={1} />;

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
};

interface PerkTreeProps {
  nodes: TreeNode[];
}

const PerkRow = ({ nodes }: PerkTreeProps) => (
  <div>
    {Array.from({ length: TREE_WIDTH }, (_, column) => (
      <Perk node={nodes.find(({ x }) => x === column)} />
    ))}
  </div>
);

export const PerkTree = ({ nodes }: PerkTreeProps) => {
  const height = Math.max(...nodes.map(({ y }) => y)) + 1;

  return (
    <div direction="column" align="center" margin={{ top: 8, bottom: 8, left: 6, right: 6 }}>
      {Array.from({ length: height }, (_, row) => (
        <PerkRow nodes={nodes.filter(({ y }) => y === row)} />
      ))}
    </div>
  );
};

interface PerkCurrencyProps {
  name: string;
  color: string;
  earned: number;
  spent: number;
  t: LocalizeFunction;
}

export const PerkCurrency = ({ name, color, earned, spent, t }: PerkCurrencyProps) => (
  <box direction="column" location="center" width="100%">
    <text margin={{ top: 8, bottom: 4, left: 6, right: 6 }}>{`${color}${name}`}</text>
    <text
      margin={{ top: 0, bottom: 2, left: 10, right: 10 }}
    >{`§7${t("skyblock.earned")}: ${color}${t(earned)}`}</text>
    <text
      margin={{ top: 0, bottom: 8, left: 10, right: 10 }}
    >{`§7${t("skyblock.spent")}: ${color}${t(spent)}`}</text>
  </box>
);
