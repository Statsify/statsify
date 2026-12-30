/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { If, type SidebarItem, Table } from "#components";
import { GridRows } from "./components/ItemGrid.js";
import { formatTime, prettify } from "@statsify/util";
import type { LocalizeFunction } from "@statsify/discord";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

interface MobTableProps {
  title: string;
  mobs: { id: string; count: number }[];
  color: string;
  t: LocalizeFunction;
}

const MobTable = ({ title, mobs, color, t }: MobTableProps) => (
  <Table.ts title={`${color}${title}`}>
    <GridRows columns={3}>
      {mobs.map(({ id, count }) => (
        <Table.td title={prettify(id)} value={t(count)} color={color} size="small" />
      ))}
    </GridRows>
  </Table.ts>
);

export const SkyBlockMiscProfile = ({ profile, t, ...card }: SkyBlockProfileProps<"misc">) => {
  const misc = profile.member.misc;
  const none = t("skyblock.none");

  const sidebar: SidebarItem[] = [
    [t("stats.kills"), t(misc.kills), "§a"],
    [t("stats.deaths"), t(misc.deaths), "§c"],
    [
      t("skyblock.highestDamage"),
      misc.highestCriticalDamage === undefined ? none : t(Math.floor(misc.highestCriticalDamage)),
      "§6",
    ],
    [t("skyblock.giftsGiven"), t(misc.giftsGiven), "§d"],
  ];

  const auctionStats: [string, number][] = [
    [t("skyblock.auctionStats.created"), misc.auctions.created],
    [t("skyblock.auctionStats.completed"), misc.auctions.completed],
    [t("skyblock.auctionStats.won"), misc.auctions.won],
    [t("skyblock.auctionStats.bids"), misc.auctions.bids],
    [t("skyblock.auctionStats.highestBid"), misc.auctions.highestBid],
    [t("skyblock.auctionStats.goldSpent"), misc.auctions.goldSpent],
    [t("skyblock.auctionStats.goldEarned"), misc.auctions.goldEarned],
    [t("skyblock.auctionStats.fees"), misc.auctions.fees],
  ];

  const { summoned, eyesPlaced, fastestKill = 0, mostDamage = 0 } = misc.dragons;

  const dragonStats: [string, string][] = [
    [t("skyblock.dragonsSummoned"), t(summoned)],
    [t("skyblock.eyesPlaced"), t(eyesPlaced)],
    [t("skyblock.fastestKill"), fastestKill > 0 ? formatTime(fastestKill) : none],
    [t("skyblock.mostDamage"), mostDamage > 0 ? t(Math.floor(mostDamage)) : none],
  ];

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>
        <If condition={misc.topKills.length > 0}>
          <MobTable title={t("skyblock.topKills")} mobs={misc.topKills} color="§a" t={t} />
        </If>
        <If condition={misc.topDeaths.length > 0}>
          <MobTable title={t("skyblock.topDeaths")} mobs={misc.topDeaths} color="§c" t={t} />
        </If>
        <Table.ts title={`§6${t("skyblock.auctionHouse")}`}>
          <GridRows columns={4}>
            {auctionStats.map(([title, value]) => (
              <Table.td title={title} value={t(Math.floor(value))} color="§6" size="small" />
            ))}
          </GridRows>
        </Table.ts>
        <Table.ts title={`§5${t("skyblock.dragons")}`}>
          <GridRows columns={4}>
            {dragonStats.map(([title, value]) => (
              <Table.td title={title} value={value} color="§5" size="small" />
            ))}
          </GridRows>
        </Table.ts>
      </Table.table>
    </Card>
  );
};
