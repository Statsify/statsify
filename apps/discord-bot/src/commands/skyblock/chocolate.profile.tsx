/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card, EmptyCard } from "./components/Card.js";
import { type SidebarItem, Table } from "#components";
import { GridRows } from "./components/ItemGrid.js";
import { RARITY_COLORS } from "./skyblock-format.js";
import { prettify, romanNumeral } from "@statsify/util";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const COLUMNS = 4;

export const SkyBlockChocolateProfile = ({ profile, t, ...card }: SkyBlockProfileProps) => {
  const chocolate = profile.member.chocolate;

  if (!chocolate) {
    return <EmptyCard {...card} name={profile.displayName} text={t("skyblock.noChocolate")} />;
  }

  const sidebar: SidebarItem[] = [
    [t("skyblock.prestige"), romanNumeral(chocolate.level), "§d"],
    [t("skyblock.chocolate"), t(chocolate.chocolate), "§6"],
    [t("skyblock.allTimeChocolate"), t(chocolate.total), "§6"],
    [
      t("skyblock.sincePrestige"),
      chocolate.nextPrestige === undefined
        ? t(chocolate.sincePrestige)
        : `${t(chocolate.sincePrestige)}§7/§6${t(chocolate.nextPrestige)}`,
      "§6",
    ],
    [t("skyblock.timeTower"), t(chocolate.timeTower), "§d"],
    [t("skyblock.duplicateRabbits"), t(chocolate.duplicates), "§a"],
    [t("skyblock.eggLocations"), t(chocolate.eggLocations), "§b"],
  ];

  const rabbits = chocolate.rabbits.map(({ rarity, found, total }) => (
    <Table.td
      title={prettify(rarity)}
      value={`${t(found)}§7/${t(total)}`}
      color={RARITY_COLORS[rarity]}
      size="small"
    />
  ));

  const employeeNames: Record<string, string | undefined> = {
    rabbit_father: t("skyblock.employeeNames.rabbit_father"),
    rabbit_grandma: t("skyblock.employeeNames.rabbit_grandma"),
  };

  const employees = chocolate.employees.map(({ employee, level }) => (
    <Table.td
      title={employeeNames[employee] ?? prettify(employee)}
      value={t(level)}
      color="§a"
      size="small"
    />
  ));

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>
        <Table.ts title={`§a${t("skyblock.rabbits")}`}>
          <GridRows columns={COLUMNS} spreadLastRow>
            {rabbits}
          </GridRows>
        </Table.ts>
        <Table.ts title={`§a${t("skyblock.employees")}`}>
          <GridRows columns={COLUMNS} spreadLastRow>
            {employees}
          </GridRows>
        </Table.ts>
      </Table.table>
    </Card>
  );
};
