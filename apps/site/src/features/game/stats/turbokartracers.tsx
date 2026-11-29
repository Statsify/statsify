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
  TurboKartRacersModes,
} from "@statsify/schemas";

type TurboKartRacers = PlayerStats["turbokartracers"];
type Mode = ApiModeFromGameModes<TurboKartRacersModes>;

const { Stat } = partsFor<TurboKartRacers>();

function Overview() {
  return (
    <Sidebar>
      <Stat path="coins" color="§6" />
      <Stat path="tokens" color="§e" />
      <Stat path="boxesPickedUp" color="§c" />
      <Stat path="grandPrixTokens" color="§b" />
      <Stat path="lapsCompleted" color="§2" />
    </Sidebar>
  );
}

function Page() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="goldRate" color="§6" suffix="%" />
        <Stat path="trophyRate" color="§b" suffix="%" />
        <Stat path="gamesPlayed" color="§a" />
      </StatRow>
      <StatRow>
        <Stat path="gold" label="stats.goldTrophies" color="§#ffd700" />
        <Stat path="silver" label="stats.silverTrophies" color="§#c0c0c0" />
        <Stat path="bronze" label="stats.bronzeTrophies" color="§#cd7f32" />
        <Stat path="total" label="stats.totalTrophies" color="§a" />
      </StatRow>
    </MainTable>
  );
}

export const TURBO_KART_RACERS_PAGE: StatsGame<TurboKartRacers, Mode> = {
  Overview,
  Page,
  level: (turbokartracers) => ({
    key: "gold",
    label: "stats.prefix",
    current: turbokartracers.naturalPrefix,
    natural: turbokartracers.currentPrefix,
    next: turbokartracers.nextPrefix,
    progression: turbokartracers.progression,
    progress: "stats.progression.goldTrophy",
  }),
  record: () => null,
};
