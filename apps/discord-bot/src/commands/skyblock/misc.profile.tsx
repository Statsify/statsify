/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { type SidebarItem, Table } from "#components";
import { GridRows } from "./components/ItemGrid.js";
import { formatTime, prettify } from "@statsify/util";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

export const SkyBlockMiscProfile = ({ profile, t, ...card }: SkyBlockProfileProps) => {
  const misc = profile.member.misc!;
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

  const auctions = auctionStats.map(([title, value]) => (
    <Table.td title={title} value={t(Math.floor(value))} color="§6" size="small" />
  ));

  const { dragons } = misc;
  const { fastestKill = 0, mostDamage = 0 } = dragons;
  const dragonCells = [
    <Table.td
      title={t("skyblock.dragonsSummoned")}
      value={t(dragons.summoned)}
      color="§5"
      size="small"
    />,
    <Table.td
      title={t("skyblock.eyesPlaced")}
      value={t(dragons.eyesPlaced)}
      color="§5"
      size="small"
    />,
    <Table.td
      title={t("skyblock.fastestKill")}
      value={fastestKill > 0 ? formatTime(fastestKill) : none}
      color="§5"
      size="small"
    />,
    <Table.td
      title={t("skyblock.mostDamage")}
      value={mostDamage > 0 ? t(Math.floor(mostDamage)) : none}
      color="§5"
      size="small"
    />,
  ];

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>
        {misc.topKills.length > 0 ? (
          <Table.ts title={`§a${t("skyblock.topKills")}`}>
            <GridRows columns={3} spreadLastRow>
              {misc.topKills.map(({ id, count }) => (
                <Table.td title={prettify(id)} value={t(count)} color="§a" size="small" />
              ))}
            </GridRows>
          </Table.ts>
        ) : (
          <></>
        )}
        {misc.topDeaths.length > 0 ? (
          <Table.ts title={`§c${t("skyblock.topDeaths")}`}>
            <GridRows columns={3} spreadLastRow>
              {misc.topDeaths.map(({ id, count }) => (
                <Table.td title={prettify(id)} value={t(count)} color="§c" size="small" />
              ))}
            </GridRows>
          </Table.ts>
        ) : (
          <></>
        )}
        <Table.ts title={`§6${t("skyblock.auctionHouse")}`}>
          <GridRows columns={4}>{auctions}</GridRows>
        </Table.ts>
        <Table.ts title={`§5${t("skyblock.dragons")}`}>
          <GridRows columns={4}>{dragonCells}</GridRows>
        </Table.ts>
      </Table.table>
    </Card>
  );
};
