/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type ItemIcons, ItemSlot } from "./ItemSlot.js";
import { If, Table } from "#components";
import { arrayGroup } from "@statsify/util";
import { useChildren } from "@statsify/rendering";
import type { ItemTexture } from "@statsify/skyblock";

export interface GridRowsProps {
  columns: number;
  padLastRow?: boolean;
  children: JSX.Children;
}

export const GridRows = ({ columns, padLastRow = false, children }: GridRowsProps) => (
  <>
    {arrayGroup(useChildren(children), columns).map((row) => (
      <Table.tr>
        {padLastRow
          ? [...row, ...Array.from({ length: columns - row.length }, () => <div />)]
          : row}
      </Table.tr>
    ))}
  </>
);

export interface ItemGridEntry {
  texture?: ItemTexture;
  badge?: ItemTexture;
  name: string;
  value: string;
}

export interface ItemGridProps {
  items: ItemGridEntry[];
  icons?: ItemIcons;
  columns?: number;
  stacked?: boolean;
  padLastRow?: boolean;
}

interface ItemCellProps {
  item: ItemGridEntry;
  icons?: ItemIcons;
  stacked: boolean;
}

const ItemCell = ({ item, icons, stacked }: ItemCellProps) => {
  const { texture, badge, name, value } = item;

  return (
    <box width="100%" padding={{ left: 8, right: 8, top: 4, bottom: 4 }}>
      <If condition={icons}>{(icons) => <ItemSlot icon={texture && icons.get(texture)} />}</If>
      <If condition={badge && icons?.get(badge)}>
        {(image) => <img image={image} width={16} height={16} margin={{ left: -14, top: 18 }} />}
      </If>
      {stacked ? (
        <>
          <div direction="column" margin={{ left: 8, right: 4 }}>
            <text align="left" margin={{ top: 0, bottom: 2 }}>
              {name}
            </text>
            <text align="left" margin={{ top: 0, bottom: 0 }}>
              {value}
            </text>
          </div>
          <div width="remaining" />
        </>
      ) : (
        <>
          <text margin={{ left: 8, right: 4, top: 6, bottom: 6 }}>{name}</text>
          <div width="remaining" margin={{ left: 4, right: 4 }} />
          <text>{value}</text>
        </>
      )}
    </box>
  );
};

export const ItemGrid = ({
  items,
  icons,
  columns = 2,
  stacked = false,
  padLastRow = false,
}: ItemGridProps) => (
  <Table.table>
    <GridRows columns={columns} padLastRow={padLastRow}>
      {items.map((item) => (
        <ItemCell item={item} icons={icons} stacked={stacked} />
      ))}
    </GridRows>
  </Table.table>
);
