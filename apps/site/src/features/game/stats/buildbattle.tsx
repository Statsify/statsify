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
  BuildBattleModes,
  PlayerStats,
} from "@statsify/schemas";

type BuildBattle = PlayerStats["buildbattle"];
type Mode = ApiModeFromGameModes<BuildBattleModes>;

const { Stat } = partsFor<BuildBattle>();

function Overview() {
  return (
    <Sidebar>
      <Stat path="coins" color="§6" />
      <Stat path="score" color="§a" />
      <Stat path="votes" color="§c" />
      <Stat path="superVotes" color="§b" />
      <Stat path="correctGuesses" color="§9" />
      <Stat path="speedBuilders.perfectBuilds" color="§e" />
    </Sidebar>
  );
}

function Page() {
  return (
    <MainTable title="stats.wins">
      <StatRow>
        <Stat path="overall.wins" name="§eOverall" color="§a" />
        <Stat path="pro.wins" name="§ePro" color="§a" />
        <Stat path="speedBuilders.wins" name="§eSpeed Builders" color="§a" />
      </StatRow>
      <StatRow>
        <Stat path="solo.wins" name="§eSolo" color="§a" />
        <Stat path="teams.wins" name="§eTeams" color="§a" />
        <Stat path="guessTheBuild.wins" name="§eGTB" color="§a" />
      </StatRow>
    </MainTable>
  );
}

export const BUILD_BATTLE_PAGE: StatsGame<BuildBattle, Mode> = {
  Overview,
  Page,
  level: (buildbattle) => ({
    key: "score",
    label: "stats.title",
    current: buildbattle.titleFormatted,
    natural: buildbattle.naturalTitleFormatted,
    next: buildbattle.nextTitleFormatted,
    progression: buildbattle.progression,
    progress: "stats.progression.score",
  }),
  record: () => "overall",
};
