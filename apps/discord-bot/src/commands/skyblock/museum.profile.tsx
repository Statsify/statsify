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
import { MUSEUM_MILESTONES, hasMuseum } from "@statsify/skyblock";
import { formatFraction } from "./skyblock-format.js";
import { prettify } from "@statsify/util";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

export const SkyBlockMuseumProfile = ({ profile, t, ...card }: SkyBlockProfileProps<"museum">) => {
  const { museum } = profile.member;

  if (!museum) {
    const text = hasMuseum(profile)
      ? t("skyblock.noMuseum")
      : t("skyblock.noMuseumAccess", { mode: prettify(profile.gameMode) });

    return <EmptyCard {...card} name={profile.displayName} text={text} />;
  }

  const sidebar: SidebarItem[] = [
    [t("skyblock.museumValue"), t(Math.floor(museum.value)), "§6"],
    [t("skyblock.itemsDonated"), t(museum.itemsDonated), "§a"],
    [t("skyblock.specialItems"), t(museum.specialItems), "§d"],
    [
      t("skyblock.appraised"),
      t(museum.appraisal ? "skyblock.yes" : "skyblock.no"),
      museum.appraisal ? "§a" : "§c",
    ],
    [t("skyblock.museumXp"), formatFraction(t, museum.xp, museum.maxXp, "§b"), "§b"],
    [
      t("skyblock.museumMilestone"),
      formatFraction(t, museum.milestone, MUSEUM_MILESTONES, "§e"),
      "§e",
    ],
  ];

  const categories = museum.donated.map(({ category, count, total }) => (
    <Table.td
      title={prettify(category)}
      value={formatFraction(t, count, total, "§a")}
      color="§a"
      size="small"
    />
  ));

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>
        <GridRows columns={3}>{categories}</GridRows>
      </Table.table>
    </Card>
  );
};
