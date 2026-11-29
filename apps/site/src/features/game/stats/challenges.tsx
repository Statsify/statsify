/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  Sidebar,
  StatList,
  type StatPath,
  type StatsGame,
  gameHeading,
  gameName,
  modeName,
  partsFor,
  rankPaths,
  useMovedPaths,
  usePage,
  useStatList,
  useStats,
} from "./parts";
import type {
  ApiModeFromGameModes,
  ChallengeModes,
  PlayerStats,
} from "@statsify/schemas";

type Challenges = PlayerStats["challenges"];
type Mode = ApiModeFromGameModes<ChallengeModes>;
type Game = Exclude<Mode, "overall">;

const { Stat, StatLine, Ranking } = partsFor<Challenges>();

const getGame = (path: StatPath<Challenges>) =>
  path.slice(0, path.indexOf("."));

// Rows grow with a game's challenges, as the card's do.
const rankSize = (challenges: string[]) =>
  challenges.length < 4 ? 4 : challenges.length ** 0.5;

function Overview({ mode }: { mode: Mode }) {
  const page = usePage();

  return (
    <Sidebar>
      <Stat path="total" color="§b" glossary="challengesTotal" />
      {mode !== "overall" && (
        <Stat
          path={`${mode}.total`}
          label="stats.game-total"
          params={{ game: modeName(page, mode) }}
          color="§a"
          glossary="challengesTotal"
        />
      )}
    </Sidebar>
  );
}

function Games() {
  const challenges = useStats<Challenges>();
  const page = usePage();
  const totals = useMovedPaths(useStatList<Challenges>("games"));

  return (
    <StatList>
      {rankPaths(challenges, totals).map((path) => (
        <StatLine
          key={path}
          path={path}
          name={gameName(page, getGame(path))}
          icon={getGame(path)}
          color="§f"
        />
      ))}
    </StatList>
  );
}

function GameChallenges({ mode }: { mode: Game }) {
  const challenges = useStatList<Challenges>(mode);

  return (
    <Ranking
      paths={challenges}
      size={rankSize(challenges)}
      colors={["§a", "§e", "§6", "§c", "§4"]}
    />
  );
}

function Page({ mode }: { mode: Mode }) {
  return mode === "overall" ? <Games /> : <GameChallenges mode={mode} />;
}

export const CHALLENGES_PAGE: StatsGame<Challenges, Mode> = {
  Overview,
  Page,
  heading: gameHeading,
  level: () => null,
  record: () => null,
};
