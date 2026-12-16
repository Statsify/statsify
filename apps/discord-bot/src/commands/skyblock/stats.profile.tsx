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
import { PLAYER_STATS, type StatGroup } from "@statsify/skyblock";
import { GridRows } from "./components/ItemGrid.js";
import { prettify } from "@statsify/util";
import { roundTo } from "@statsify/math";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const STATS = new Map(PLAYER_STATS.map((stat) => [stat.id, stat]));

const STAT_PAGES = {
  combat: ["combat"],
  gathering: ["mining", "farming", "foraging", "fishing"],
  misc: ["misc", "wisdoms"],
} as const satisfies Record<string, StatGroup[]>;

const COLUMNS: Record<keyof typeof STAT_PAGES, number> = {
  combat: 4,
  gathering: 3,
  misc: 4,
};

interface SkyBlockStatsProfileProps extends SkyBlockProfileProps {
  page: keyof typeof STAT_PAGES;
}

export const SkyBlockStatsProfile = ({ profile, t, page, ...card }: SkyBlockStatsProfileProps) => {
  const { stats, weapon } = profile.member.stats!;
  const sidebar: SidebarItem[] = weapon ? [[t("skyblock.weapon"), weapon, "§f"]] : [];

  const groupNames: Record<StatGroup, string> = {
    combat: t("skyblock.statGroups.combat"),
    mining: t("skyblock.statGroups.mining"),
    farming: t("skyblock.statGroups.farming"),
    foraging: t("skyblock.statGroups.foraging"),
    fishing: t("skyblock.statGroups.fishing"),
    misc: t("skyblock.statGroups.misc"),
    wisdoms: t("skyblock.statGroups.wisdoms"),
  };

  const groups: JSX.Element[] = [];
  for (const group of STAT_PAGES[page]) {
    const cells: JSX.Element[] = [];
    for (const { stat, total } of stats) {
      const info = STATS.get(stat)!;
      if (info.group !== group) continue;

      const unit = "percent" in info && info.percent ? "%" : "";
      cells.push(
        <Table.td
          title={info.symbol ? `${info.symbol} ${prettify(stat)}` : prettify(stat)}
          value={`${t(roundTo(total, 1))}${unit}`}
          color={info.color}
          size="small"
        />
      );
    }

    if (cells.length === 0) continue;
    groups.push(
      <Table.ts title={`§e${groupNames[group]}`}>
        <GridRows columns={COLUMNS[page]} spreadLastRow>
          {cells}
        </GridRows>
      </Table.ts>
    );
  }

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      {groups.length > 0 ? (
        <Table.table>{groups}</Table.table>
      ) : (
        <Empty text={t("skyblock.noStats")} />
      )}
    </Card>
  );
};
