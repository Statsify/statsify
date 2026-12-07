/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  MainTable,
  Selections,
  Sidebar,
  StatList,
  StatRow,
  type StatsGame,
  StatTable,
  doneColor,
  partsFor,
  useMovedPaths,
  usePage,
  useStatList,
} from "./parts";
import { formatTime, prettify } from "@statsify/util/util";
import type { ApiModeFromGameModes, PlayerStats, SkyWarsModes } from "@statsify/schemas";

type SkyWars = PlayerStats["skywars"];
type Mode = ApiModeFromGameModes<SkyWarsModes>;
type TableMode = Exclude<Mode, "challenges">;

const { Stat, Selection, StatLine } = partsFor<SkyWars>();

function Overview() {
  return (
    <Sidebar>
      <Stat path="coins" color="§6" />
      <Stat path="tokens" color="§2" />
      <Stat path="souls" color="§b" />
      <Stat path="opals" color="§9" />
      <Stat path="heads" color="§5" />
      <Stat path="potionsBrewed" color="§d" />
    </Sidebar>
  );
}

function Games({ mode }: { mode: TableMode }) {
  return (
    <StatTable title="game.sections.games">
      <StatRow>
        <Stat path={`${mode}.gamesPlayed`} color="§e" />
      </StatRow>
    </StatTable>
  );
}

function Headline({ mode }: { mode: TableMode }) {
  const { session } = usePage();

  return (
    <MainTable aside={<Games mode={mode} />}>
      <StatRow>
        <Stat path={`${mode}.wins`} color="§a" />
        <Stat path={`${mode}.losses`} color="§c" />
        <Stat path={`${mode}.wlr`} color="§6" />
      </StatRow>
      <StatRow>
        <Stat path={`${mode}.kills`} color="§a" />
        <Stat path={`${mode}.deaths`} color="§c" />
        <Stat path={`${mode}.kdr`} color="§6" />
      </StatRow>
      <StatRow>
        <Stat path={`${mode}.assists`} color="§a" />
        <Stat path={`${mode}.playtime`} color="§c" format={formatTime} />
        {session && <Stat path={`${mode}.kit`} color="§6" format={prettify} />}
      </StatRow>
      {!session && (
        <Selections>
          <Selection path={`${mode}.kit`} color="§6" format={prettify} />
        </Selections>
      )}
      {session && (
        <StatRow>
          <Stat path="level" label="stats.levelsGained" color="§b" />
          <Stat path="exp" label="stats.expGained" color="§b" />
        </StatRow>
      )}
    </MainTable>
  );
}

function Challenges() {
  const challenges = useMovedPaths(useStatList<SkyWars>("challenges"));

  return (
    <StatList>
      {challenges.map((path) => (
        <StatLine key={path} path={path} color={doneColor} />
      ))}
    </StatList>
  );
}

function Page({ mode }: { mode: Mode }) {
  return mode === "challenges" ? <Challenges /> : <Headline mode={mode} />;
}

export const SKYWARS_PAGE: StatsGame<SkyWars, Mode> = {
  Overview,
  Page,
  sessionProgression: true,
  heading: ({ mode }) => (mode === "challenges" ? { word: "game.challenges", mode: null } : {}),
  level: (skywars, mode) =>
    mode === "challenges"
      ? null
      : {
          key: "exp",
          current: skywars.levelFormatted,
          natural: skywars.naturalLevelFormatted,
          next: skywars.nextLevelFormatted,
          progression: skywars.progression,
        },
  record: (mode) => (mode === "challenges" ? "overall" : mode),
};
