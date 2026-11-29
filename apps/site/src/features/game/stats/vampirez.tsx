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
  PlayerStats,
  VampireZModes,
} from "@statsify/schemas";

type VampireZ = PlayerStats["vampirez"];
type Mode = ApiModeFromGameModes<VampireZModes>;

const KILLS_LABELS: Record<Mode, string> = {
  human: "stats.vampires-killed",
  vampire: "stats.humans-killed",
};

const { Stat } = partsFor<VampireZ>();

function Overview() {
  return (
    <Sidebar>
      <Stat path="coins" color="§6" />
      <Stat path="tokens" color="§e" />
      <Stat path="overallWins" color="§a" />
      <Stat path="zombieKills" color="§2" />
      <Stat path="mostVampireKills" color="§c" session={false} />
    </Sidebar>
  );
}

function Page({ mode }: { mode: Mode }) {
  return (
    <MainTable>
      <StatRow>
        <Stat path={`${mode}.wins`} color="§e" />
        <Stat path={`${mode}.kills`} label={KILLS_LABELS[mode]} color="§a" />
        <Stat path={`${mode}.deaths`} color="§c" />
        <Stat path={`${mode}.kdr`} color="§6" />
      </StatRow>
    </MainTable>
  );
}

export const VAMPIREZ_PAGE: StatsGame<VampireZ, Mode> = {
  Overview,
  Page,
  level: (vampirez, mode) => ({
    key: mode === "human" ? "human.wins" : "vampire.kills",
    label: "stats.prefix",
    current: vampirez[mode].naturalPrefix,
    natural: vampirez[mode].currentPrefix,
    next: vampirez[mode].nextPrefix,
    progression: vampirez[mode].progression,
    progress:
      mode === "human" ? "stats.progression.win" : "stats.progression.kill",
  }),
  record: (mode) => mode,
};
