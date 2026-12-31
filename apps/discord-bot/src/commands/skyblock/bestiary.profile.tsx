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
import { formatFraction, formatProgress } from "./skyblock-format.js";
import { add } from "@statsify/math";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

export const SkyBlockBestiaryProfile = ({
  profile,
  t,
  ...card
}: SkyBlockProfileProps<"bestiary">) => {
  const bestiary = profile.member.bestiary;

  const sidebar: SidebarItem[] = [
    [t("skyblock.milestone"), t(bestiary.milestone), "§c"],
    [t("skyblock.familyTiers"), formatFraction(t, bestiary.tiers, bestiary.maxTiers), "§e"],
    [t("skyblock.maxed"), formatFraction(t, bestiary.maxed, bestiary.total), "§6"],
  ];

  const pages = bestiary.pages.map(({ category, name, families }) => {
    const tiers = add(...families.map(({ tier }) => tier));
    const maxTiers = add(...families.map(({ maxTier }) => maxTier));
    const label = category && category !== name ? `${category}: ${name}` : name;

    return (
      <Table.td title={label} value={formatProgress(t, tiers, maxTiers)} color="§f" size="small" />
    );
  });

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>
        <GridRows columns={3}>{pages}</GridRows>
      </Table.table>
    </Card>
  );
};
