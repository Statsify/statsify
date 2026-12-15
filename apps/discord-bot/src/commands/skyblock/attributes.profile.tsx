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
import { RARITY_COLORS, formatProgress } from "./skyblock-format.js";
import { GridRows } from "./components/ItemGrid.js";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const ATTRIBUTES_SHOWN = 30;

export const SkyBlockAttributesProfile = ({ profile, t, ...card }: SkyBlockProfileProps) => {
  const attributes = profile.member.attributes!;
  const shown = attributes.attributes
    .toSorted(
      (a, b) => Number(a.level === a.maxLevel) - Number(b.level === b.maxLevel) || b.level - a.level
    )
    .slice(0, ATTRIBUTES_SHOWN);

  const sidebar: SidebarItem[] = [
    [t("skyblock.unlocked"), `${t(attributes.unlocked)}§7/${t(attributes.levelable)}`, "§a"],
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
          <GridRows columns={3} spreadLastRow>
            {cells}
          </GridRows>
        </Table.table>
      ) : (
        <Empty text={t("skyblock.noAttributes")} />
      )}
    </Card>
  );
};
