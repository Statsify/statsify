/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card, EmptyCard } from "./components/Card.js";
import { type SidebarItem, Table } from "#components";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

export const SkyBlockExperimentsProfile = ({ profile, t, ...card }: SkyBlockProfileProps) => {
  const experiments = profile.member.experiments;

  if (!experiments) {
    return <EmptyCard {...card} name={profile.displayName} text={t("skyblock.noExperiments")} />;
  }

  const sidebar: SidebarItem[] = [[t("skyblock.serumsDrunk"), t(experiments.serums), "§d"]];

  const gameNames = {
    numbers: t("skyblock.experiments.numbers"),
    pairings: t("skyblock.experiments.pairings"),
    simon: t("skyblock.experiments.simon"),
  };

  const games = experiments.games.map(({ game, bonusClicks, claims, bestScore }) => (
    <Table.ts title={`§b${gameNames[game]}`}>
      <Table.tr>
        <Table.td title={t("skyblock.claims")} value={t(claims)} color="§a" size="small" />
        <Table.td title={t("skyblock.bestScore")} value={t(bestScore)} color="§e" size="small" />
        <Table.td
          title={t("skyblock.bonusClicks")}
          value={t(bonusClicks)}
          color="§d"
          size="small"
        />
      </Table.tr>
    </Table.ts>
  ));

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>{games}</Table.table>
    </Card>
  );
};
