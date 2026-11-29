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
  PlayerStats,
  QuakeModes,
} from "@statsify/schemas";

type Quake = PlayerStats["quake"];
type Mode = ApiModeFromGameModes<QuakeModes>;

const { Stat } = partsFor<Quake>();

function Overview() {
  return (
    <Sidebar>
      <Stat path="coins" color="§6" />
      <Stat path="tokens" color="§e" />
      <Stat path="godlikes" color="§3" />
      <Stat path="trigger" color="§b" suffix="s" trim />
      <Stat path="highestKillstreak" color="§4" session={false} />
    </Sidebar>
  );
}

function More({ mode }: { mode: Mode }) {
  return (
    <StatTable title="game.sections.more">
      <StatRow>
        <Stat path={`${mode}.postUpdateKills`} color="§a" />
      </StatRow>
    </StatTable>
  );
}

function Page({ mode }: { mode: Mode }) {
  return (
    <MainTable aside={<More mode={mode} />}>
      <StatRow>
        <Stat path={`${mode}.wins`} color="§a" />
        <Stat path={`${mode}.kwr`} color="§c" />
        <Stat path={`${mode}.killstreaks`} color="§6" />
      </StatRow>
      <StatRow>
        <Stat path={`${mode}.shotsFired`} color="§a" />
        <Stat path={`${mode}.headshots`} color="§c" />
        <Stat
          path={`${mode}.quakeShotAccuracy`}
          label="stats.shotAccuracy"
          color="§6"
          suffix="%"
        />
      </StatRow>
      <StatRow>
        <Stat path={`${mode}.kills`} color="§a" />
        <Stat path={`${mode}.deaths`} color="§c" />
        <Stat path={`${mode}.kdr`} color="§6" />
      </StatRow>
    </MainTable>
  );
}

export const QUAKE_PAGE: StatsGame<Quake, Mode> = {
  Overview,
  Page,
  level: (quake) => ({
    key: "overall.kills",
    label: "stats.prefix",
    current: quake.naturalPrefix,
    natural: quake.currentPrefix,
    next: quake.nextPrefix,
    progression: quake.progression,
    progress: "stats.progression.kill",
  }),
  record: (mode) => mode,
};
