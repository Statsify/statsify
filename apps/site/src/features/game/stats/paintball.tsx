/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  MainTable,
  Sidebar,
  StatRow,
  type StatsGame,
  StatTable,
  partsFor,
} from "./parts";
import type {
  ApiModeFromGameModes,
  PaintballModes,
  PlayerStats,
} from "@statsify/schemas";
import { formatTime, prettify } from "@statsify/util/util";

type Paintball = PlayerStats["paintball"];
type Mode = ApiModeFromGameModes<PaintballModes>;

const { Stat, Selection } = partsFor<Paintball>();

function Overview() {
  return (
    <Sidebar selections={<Selection path="hat" color="§7" format={prettify} />}>
      <Stat path="coins" color="§6" />
      <Stat path="tokens" color="§e" />
      <Stat path="forcefieldTime" color="§9" format={formatTime} />
      <Stat path="killstreaks" color="§b" />
    </Sidebar>
  );
}

function Page() {
  // Not a component, so MainTable can tell a session leaves this table out and
  // let the headline take its row.
  const perks = (
    <StatTable name="§6Perks" session={false}>
      <StatRow>
        <Stat path="perks.adrenaline" color="§4" />
        <Stat path="perks.endurance" color="§d" />
        <Stat path="perks.fortune" color="§2" />
      </StatRow>
      <StatRow>
        <Stat path="perks.godfather" color="§e" />
        <Stat path="perks.headstart" color="§c" />
        <Stat path="perks.superluck" color="§6" />
        <Stat path="perks.transfusion" color="§b" />
      </StatRow>
    </StatTable>
  );

  return (
    <MainTable aside={perks}>
      <StatRow>
        <Stat path="wins" color="§a" />
        <Stat path="shotsFired" color="§c" />
        <Stat path="shotAccuracy" color="§6" suffix="%" />
      </StatRow>
      <StatRow>
        <Stat path="kills" color="§a" />
        <Stat path="deaths" color="§c" />
        <Stat path="kdr" color="§6" />
      </StatRow>
    </MainTable>
  );
}

export const PAINTBALL_PAGE: StatsGame<Paintball, Mode> = {
  Overview,
  Page,
  level: (paintball) => ({
    key: "kills",
    label: "stats.prefix",
    current: paintball.naturalPrefix,
    natural: paintball.currentPrefix,
    next: paintball.nextPrefix,
    progression: paintball.progression,
    progress: "stats.progression.kill",
  }),
  record: () => "",
};
