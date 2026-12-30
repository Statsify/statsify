/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card, EmptyCard } from "./components/Card.js";
import { RIFT_TOTALS } from "@statsify/skyblock";
import { Table } from "#components";
import type { LocalizeFunction } from "@statsify/discord";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const formatProgress = (t: LocalizeFunction, value: number, max: number) =>
  `${value >= max ? "§6" : "§e"}${t(value)}§7/${t(max)}`;

export const SkyBlockRiftProfile = ({ profile, t, ...card }: SkyBlockProfileProps<"rift">) => {
  const rift = profile.member.rift;

  if (!rift) {
    return <EmptyCard {...card} name={profile.displayName} text={t("skyblock.noRift")} />;
  }

  return (
    <Card {...card} name={profile.displayName}>
      <Table.table>
        <Table.tr>
          <Table.td title={t("skyblock.motes")} value={t(Math.floor(rift.motes))} color="§d" />
          <Table.td
            title={t("skyblock.lifetimeMotes")}
            value={t(Math.floor(rift.lifetimeMotes))}
            color="§d"
          />
          <Table.td title={t("skyblock.visits")} value={t(rift.visits)} color="§a" />
        </Table.tr>
        <Table.tr>
          <Table.td
            title={t("skyblock.enigmaSouls")}
            value={formatProgress(t, rift.enigmaSouls, RIFT_TOTALS.enigmaSouls)}
            color="§5"
          />
          <Table.td
            title={t("skyblock.timecharms")}
            value={formatProgress(t, rift.timecharms, RIFT_TOTALS.timecharms)}
            color="§a"
          />
          <Table.td
            title={t("skyblock.catsFound")}
            value={formatProgress(t, rift.catsFound, RIFT_TOTALS.catsFound)}
            color="§6"
          />
        </Table.tr>
      </Table.table>
    </Card>
  );
};
