/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ARCADE, cardColors } from "@statsify/catalog";
import { Historical, Table } from "../../../components/index.js";
import { HypixelSays } from "@statsify/schemas";
import type { LocalizeFunction, ProfileTime } from "../../../types.js";

const color = cardColors(ARCADE, "hypixelSays");

interface HypixelSaysTableProps {
  stats: HypixelSays;
  t: LocalizeFunction;
  time: ProfileTime;
}

export const HypixelSaysTable = ({ stats, t, time }: HypixelSaysTableProps) => (
  <Table.table>
    <Table.ts title="§6Hypixel Says">
      <Table.tr>
        <Table.td title={t("stats.wins")} value={t(stats.wins)} color={color("wins")} />
        <Table.td
          title={t("stats.roundWins")}
          value={t(stats.roundsWon)}
          color={color("roundsWon")}
        />
      </Table.tr>
      <Table.tr>
        <Table.td title={t("stats.points")} value={t(stats.points)} color={color("points")} />
        <Historical.exclude time={time}>
          <Table.td
            title={t("stats.maxPoints")}
            value={t(stats.maxScore)}
            color={color("maxScore")}
          />
        </Historical.exclude>
      </Table.tr>
    </Table.ts>
    <Table.tr>
      <Table.ts title="§6Simon Says">
        <Table.tr>
          <Table.td
            title={t("stats.wins")}
            value={t(stats.simonSays.wins)}
            color={color("simonSays.wins")}
            size="small"
          />
          <Table.td
            title={t("stats.roundWins")}
            value={t(stats.simonSays.roundsWon)}
            color={color("simonSays.roundsWon")}
            size="small"
          />
        </Table.tr>
        <Table.tr>
          <Table.td
            title={t("stats.points")}
            value={t(stats.simonSays.points)}
            color={color("simonSays.points")}
            size="small"
          />
          <Historical.exclude time={time}>
            <Table.td
              title={t("stats.maxPoints")}
              value={t(stats.simonSays.maxScore)}
              color={color("simonSays.maxScore")}
              size="small"
            />
          </Historical.exclude>
        </Table.tr>
      </Table.ts>
      <Table.ts title="§6Santa Says">
        <Table.tr>
          <Table.td
            title={t("stats.wins")}
            value={t(stats.santaSays.wins)}
            color={color("santaSays.wins")}
            size="small"
          />
          <Table.td
            title={t("stats.roundWins")}
            value={t(stats.santaSays.roundsWon)}
            color={color("santaSays.roundsWon")}
            size="small"
          />
        </Table.tr>
        <Table.tr>
          <Table.td
            title={t("stats.points")}
            value={t(stats.santaSays.points)}
            color={color("santaSays.points")}
            size="small"
          />
          <Historical.exclude time={time}>
            <Table.td
              title={t("stats.maxPoints")}
              value={t(stats.santaSays.maxScore)}
              color={color("santaSays.maxScore")}
              size="small"
            />
          </Historical.exclude>
        </Table.tr>
      </Table.ts>
    </Table.tr>
  </Table.table>
);
