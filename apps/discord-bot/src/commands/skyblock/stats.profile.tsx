/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { Empty } from "./components/Empty.js";
import { If, type SidebarItem, Table } from "#components";
import { PLAYER_STATS, type PlayerStat, type StatGroup } from "@statsify/skyblock";
import { GridRows } from "./components/ItemGrid.js";
import { prettify } from "@statsify/util";
import { roundTo } from "@statsify/math";
import type { LocalizeFunction } from "@statsify/discord";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const STATS = new Map(PLAYER_STATS.map((stat) => [stat.id, stat]));

const STAT_PAGES = {
  combat: { groups: ["combat"], columns: 4 },
  gathering: { groups: ["mining", "farming", "foraging", "fishing"], columns: 3 },
  misc: { groups: ["misc", "wisdoms"], columns: 4 },
} as const satisfies Record<string, { groups: StatGroup[]; columns: number }>;

interface StatCellProps {
  stat: PlayerStat;
  total: number;
  t: LocalizeFunction;
}

const StatCell = ({ stat, total, t }: StatCellProps) => {
  const info = STATS.get(stat)!;
  const unit = "percent" in info && info.percent ? "%" : "";

  return (
    <Table.td
      title={info.symbol ? `${info.symbol} ${prettify(stat)}` : prettify(stat)}
      value={`${t(roundTo(total, 1))}${unit}`}
      color={info.color}
      size="small"
    />
  );
};

interface SkyBlockStatsProfileProps extends SkyBlockProfileProps<"stats"> {
  page: keyof typeof STAT_PAGES;
}

export const SkyBlockStatsProfile = ({ profile, t, page, ...card }: SkyBlockStatsProfileProps) => {
  const { stats, weapon, inDungeon, noInventory, noSkills } = profile.member.stats;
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

  const { groups, columns } = STAT_PAGES[page];
  const tables: JSX.Element[] = [];

  for (const group of groups) {
    const groupStats = stats.filter(({ stat }) => STATS.get(stat)!.group === group);

    if (groupStats.length === 0) continue;

    tables.push(
      <Table.ts title={`§e${groupNames[group]}`}>
        <GridRows columns={columns}>
          {groupStats.map(({ stat, total }) => (
            <StatCell stat={stat} total={total} t={t} />
          ))}
        </GridRows>
      </Table.ts>
    );
  }

  const getHiddenNote = () => {
    if (profile.newProfile) return undefined;
    if (noInventory && noSkills) return t("skyblock.gearAndSkillsHidden");
    if (noInventory) return t("skyblock.gearHidden");

    return noSkills ? t("skyblock.skillsHidden") : undefined;
  };

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>{tables}</Table.table>
      <If condition={inDungeon}>
        <Empty text={t("skyblock.gearInDungeon")} color="§c" />
      </If>
      <If condition={getHiddenNote()}>{(note) => <Empty text={note} color="§c" />}</If>
    </Card>
  );
};
