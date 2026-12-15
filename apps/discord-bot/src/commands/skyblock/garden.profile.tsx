/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card, EmptyCard } from "./components/Card.js";
import { type SidebarItem, Table } from "#components";
import { ItemGrid } from "./components/ItemGrid.js";
import { LevelBar } from "./components/LevelBar.js";
import { arrayGroup } from "@statsify/util";
import type { MemberView } from "@statsify/skyblock";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

export const getGardenIcons = ({ garden }: MemberView) =>
  garden?.garden?.crops.map(({ texture }) => texture).filter((texture) => texture !== undefined) ??
  [];

export const SkyBlockGardenProfile = ({ profile, t, icons, ...card }: SkyBlockProfileProps) => {
  const { copper, greenhouse, garden } = profile.member.garden!;

  const memberSidebar: SidebarItem[] = [
    [t("skyblock.copper"), t(copper), "§c"],
    [t("skyblock.greenhouseCrops"), t(greenhouse.discovered), "§d"],
    [t("skyblock.analyzed"), t(greenhouse.analyzed), "§d"],
  ];

  if (!garden) {
    return (
      <EmptyCard
        {...card}
        name={profile.displayName}
        sidebar={memberSidebar}
        text={t("skyblock.noGarden")}
      />
    );
  }

  const sidebar: SidebarItem[] = [
    ...memberSidebar,
    [t("skyblock.plots"), `${t(garden.plots.unlocked)}§7/${t(garden.plots.total)}`, "§e"],
    [t("skyblock.visitorsServed"), t(garden.visitors.served), "§a"],
    [t("skyblock.uniqueVisitors"), t(garden.visitors.unique), "§a"],
  ];

  const { level } = garden;
  const pastMax =
    level.xpForNext === undefined && level.xpCurrent > 0
      ? [`§7${t("skyblock.xpPastMax", { xp: t(Math.floor(level.xpCurrent)) })}`]
      : [];

  const crops = garden.crops.map(({ name, texture, milestone, upgrade }) => {
    const tierColor = milestone.xpForNext === undefined ? "§6" : "§e";
    const upgradeColor = upgrade.level === upgrade.maxLevel ? "§6" : "§a";

    const tier = t("skyblock.milestoneTier", { tier: milestone.level });
    const upgradeLevel = t("skyblock.cropUpgrade", { level: upgrade.level });

    return {
      texture,
      name: `§f${name}`,
      value: `${tierColor}${tier} §8• ${upgradeColor}${upgradeLevel}`,
    };
  });

  const composterNames = {
    speed: t("skyblock.composterUpgrades.speed"),
    multi_drop: t("skyblock.composterUpgrades.multiDrop"),
    fuel_cap: t("skyblock.composterUpgrades.fuelCap"),
    organic_matter_cap: t("skyblock.composterUpgrades.organicMatterCap"),
    cost_reduction: t("skyblock.composterUpgrades.costReduction"),
  };

  const composter = garden.composter.map(({ id, level, maxLevel }) => (
    <Table.td
      title={composterNames[id]}
      value={`${t(level)}§7/${t(maxLevel)}`}
      color="§2"
      size="small"
    />
  ));

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>
        <Table.tr>
          <LevelBar
            title={t("skyblock.gardenLevel")}
            level={level}
            color="§a"
            t={t}
            notes={pastMax}
          />
        </Table.tr>
      </Table.table>
      <ItemGrid items={crops} icons={icons} columns={2} spreadLastRow />
      <Table.table>
        <Table.ts title={`§2${t("skyblock.composter")}`}>
          {arrayGroup(composter, 3).map((row) => (
            <Table.tr>{row}</Table.tr>
          ))}
        </Table.ts>
      </Table.table>
    </Card>
  );
};
