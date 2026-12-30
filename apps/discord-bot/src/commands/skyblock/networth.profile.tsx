/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { If, type SidebarItem, Table } from "#components";
import { Empty } from "./components/Empty.js";
import { GridRows, ItemGrid } from "./components/ItemGrid.js";
import { formatPriceAge } from "./skyblock-format.js";
import { prettify } from "@statsify/util";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

export const SkyBlockNetworthProfile = ({
  profile,
  t,
  icons,
  ...card
}: SkyBlockProfileProps<"networth">) => {
  const networth = profile.member.networth;

  const sidebar: SidebarItem[] = [
    [t("skyblock.networth"), t(Math.floor(networth.total)), "§6"],
    [t("skyblock.unsoulbound"), t(Math.floor(networth.unsoulbound)), "§e"],
    [t("skyblock.nonCosmetic"), t(Math.floor(networth.nonCosmetic)), "§a"],
  ];

  const categories = Object.entries(networth.categories)
    .filter(([, total]) => total > 0)
    .toSorted(([, a], [, b]) => b - a);

  const totals: [string, number][] = [
    [t("stats.coins"), networth.coins],
    ...categories.map(([name, total]): [string, number] => [
      name === "enderchest" ? t("skyblock.enderChest") : prettify(name),
      total,
    ]),
  ];

  const items = networth.topItems.map(({ name, count, price, texture }) => ({
    texture,
    name: count > 1 ? `§f${name} §7x${t(count)}` : `§f${name}`,
    value: `§6${t(Math.floor(price))}`,
  }));

  const unpriced =
    networth.unpricedCount > 0
      ? `${t("skyblock.unpriced", { count: networth.unpricedCount })} • `
      : "";

  const getHiddenNote = () => {
    if (profile.newProfile) return undefined;

    const bankHidden = profile.bank === undefined;

    if (networth.noInventory && bankHidden) return t("skyblock.itemsAndBankHidden");
    if (networth.noInventory) return t("skyblock.itemsHidden");

    return bankHidden ? t("skyblock.bankHidden") : undefined;
  };

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>
        <GridRows columns={2}>
          {totals.map(([title, total]) => (
            <Table.td title={title} value={t(Math.floor(total))} color="§6" size="inline" />
          ))}
        </GridRows>
      </Table.table>
      <If condition={items.length > 0}>
        <ItemGrid items={items} icons={icons} stacked padLastRow />
      </If>
      <If condition={getHiddenNote()}>{(note) => <Empty text={note} color="§c" />}</If>
      <If condition={categories.some(([name]) => name.startsWith("rift_"))}>
        <Empty text={t("skyblock.riftNotCounted")} />
      </If>
      <Empty text={`${unpriced}${formatPriceAge(t, networth.pricesAsOf)}`} />
    </Card>
  );
};
