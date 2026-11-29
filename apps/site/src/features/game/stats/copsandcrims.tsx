/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { MainTable, Sidebar, StatRow, type StatsGame, partsFor } from "./parts";
import type {
  ApiModeFromGameModes,
  CopsAndCrimsModes,
  PlayerStats,
} from "@statsify/schemas";
import { formatRecordTime } from "@statsify/util/util";

type CopsAndCrims = PlayerStats["copsandcrims"];
type Mode = ApiModeFromGameModes<CopsAndCrimsModes>;

const { Stat } = partsFor<CopsAndCrims>();

function Overview() {
  return (
    <Sidebar>
      <Stat path="coins" color="§6" />
      <Stat path="score" color="§a" />
      <Stat path="overall.knifeKills" color="§7" />
      <Stat path="overall.headshotKills" color="§4" />
      <Stat path="overall.grenadeKills" color="§2" />
      <Stat path="overall.shotsFired" color="§6" />
    </Sidebar>
  );
}

function Defusal() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="defusal.wins" color="§a" />
        <Stat path="defusal.roundWins" color="§b" />
      </StatRow>
      <StatRow>
        <Stat path="defusal.kills" color="§a" />
        <Stat path="defusal.deaths" color="§c" />
        <Stat path="defusal.kdr" color="§6" />
        <Stat path="defusal.assists" color="§e" />
      </StatRow>
      <StatRow>
        <Stat path="defusal.bombsDefused" color="§a" />
        <Stat path="defusal.bombsPlanted" color="§c" />
      </StatRow>
    </MainTable>
  );
}

function GunGame() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="gunGame.wins" color="§a" />
        <Stat
          path="gunGame.fastestWin"
          label="stats.bestTime"
          color="§b"
          format={formatRecordTime}
          session={false}
        />
      </StatRow>
      <StatRow>
        <Stat path="gunGame.kills" color="§a" />
        <Stat path="gunGame.deaths" color="§c" />
        <Stat path="gunGame.kdr" color="§6" />
        <Stat path="gunGame.assists" color="§e" />
      </StatRow>
    </MainTable>
  );
}

function Overall({ mode }: { mode: "overall" | "deathmatch" }) {
  return (
    <MainTable>
      <StatRow>
        <Stat path={`${mode}.wins`} color="§a" />
        <Stat path={`${mode}.assists`} color="§e" />
      </StatRow>
      <StatRow>
        <Stat path={`${mode}.kills`} color="§a" />
        <Stat path={`${mode}.deaths`} color="§c" />
        <Stat path={`${mode}.kdr`} color="§6" />
      </StatRow>
    </MainTable>
  );
}

function Page({ mode }: { mode: Mode }) {
  if (mode === "defusal") return <Defusal />;
  if (mode === "gunGame") return <GunGame />;
  return <Overall mode={mode} />;
}

export const COPS_AND_CRIMS_PAGE: StatsGame<CopsAndCrims, Mode> = {
  Overview,
  Page,
  level: (copsandcrims) => ({
    key: "score",
    current: copsandcrims.levelFormatted,
    natural: copsandcrims.naturalLevelFormatted,
    next: copsandcrims.nextLevelFormatted,
    progression: copsandcrims.progression,
    progress: "stats.progression.score",
  }),
  record: (mode) => mode,
};
