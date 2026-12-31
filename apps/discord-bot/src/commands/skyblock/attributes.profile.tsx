/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { type SidebarItem, Table } from "#components";
import { Empty } from "./components/Empty.js";
import { RARITY_COLORS, formatFraction, formatProgress } from "./skyblock-format.js";
import { GridRows } from "./components/ItemGrid.js";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const ATTRIBUTES_SHOWN = 30;

export const SkyBlockAttributesProfile = ({
  profile,
  t,
  ...card
}: SkyBlockProfileProps<"attributes">) => {
  const attributes = profile.member.attributes;
  const byLevel = attributes.attributes.toSorted((a, b) => b.level - a.level);
  const unfinished = byLevel.filter(({ level, maxLevel }) => level !== maxLevel);
  const maxed = byLevel.filter(({ level, maxLevel }) => level === maxLevel);
  const shown = [...unfinished, ...maxed].slice(0, ATTRIBUTES_SHOWN);

  const sidebar: SidebarItem[] = [
    [t("skyblock.unlocked"), formatFraction(t, attributes.unlocked, attributes.levelable), "§a"],
    [t("skyblock.maxed"), t(attributes.maxed), "§6"],
    [t("skyblock.shardsOwned"), t(attributes.owned), "§b"],
  ];

  const cells = shown.map(({ attribute, rarity, level, maxLevel }) => (
    <Table.td
      title={attribute}
      value={formatProgress(t, level, maxLevel)}
      color={RARITY_COLORS[rarity]}
      size="small"
    />
  ));

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      {cells.length > 0 ? (
        <Table.table>
          <GridRows columns={3}>{cells}</GridRows>
        </Table.table>
      ) : (
        <Empty text={t("skyblock.noAttributes")} />
      )}
    </Card>
  );
};
