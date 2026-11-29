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
  type StatsPage,
  countAt,
  doneColor,
  gameHeading,
  gameName,
  getList,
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
  PlayerStats,
  QuestModes,
} from "@statsify/schemas";

type Quests = PlayerStats["quests"];
type Mode = ApiModeFromGameModes<QuestModes>;
type Game = Exclude<Mode, "overall">;
type Path = StatPath<Quests>;

// Every key but the totals holds a period's games.
type Period = {
  [K in keyof Quests]: Quests[K] extends number ? never : K;
}[keyof Quests];

const { Stat, ComputedStat, StatLine } = partsFor<Quests>();

// The API checks the period, and a session shows all time.
const toPeriod = (period = "overall") => period as Period;

const getGame = (path: Path) => path.split(".")[1];

const countQuests = (page: StatsPage, period: Period, game: string) =>
  getList(page, `${period}.${game}`).length;

// Green when all of a period's quests are done, gold when some are.
function totalColor(count: number) {
  return (done: number) => {
    if (count > 0 && done >= count) return "§a";
    return done > 0 ? "§6" : "§c";
  };
}

const monthlyTotal = ({ monthly }: Quests) =>
  Object.values(monthly).reduce((total, game) => total + game.total, 0);

function Overview({ mode, period }: { mode: Mode; period?: string }) {
  const page = usePage();
  const at = toPeriod(period);

  return (
    <Sidebar>
      <Stat path="total" color="§b" glossary="questsTotal" />
      <ComputedStat
        label="stats.monthlyTotal"
        color="§b"
        value={monthlyTotal}
        session={false}
      />
      <Stat path="weeklyTotal" color="§b" session={false} />
      <Stat path="dailyTotal" color="§b" session={false} />
      {mode !== "overall" && (
        <Stat
          path={`${at}.${mode}.total`}
          label="stats.game-total"
          params={{ game: modeName(page, mode) }}
          color="§a"
          glossary="questsTotal"
          of={at === "overall" ? undefined : countQuests(page, at, mode)}
        />
      )}
    </Sidebar>
  );
}

function Games({ period }: { period: Period }) {
  const quests = useStats<Quests>();
  const page = usePage();
  const totals = useMovedPaths(useStatList<Quests>(period));

  if (period === "overall") {
    return (
      <StatList>
        {rankPaths(quests, totals).map((path) => (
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

  const share = (path: Path) =>
    countAt(quests, path) / countQuests(page, period, getGame(path));

  return (
    <StatList>
      {totals
        .toSorted((a, b) => share(b) - share(a))
        .map((path) => {
          const count = countQuests(page, period, getGame(path));
          return (
            <StatLine
              key={path}
              path={path}
              name={gameName(page, getGame(path))}
              icon={getGame(path)}
              color={totalColor(count)}
              of={count}
            />
          );
        })}
    </StatList>
  );
}

function GameQuests({ mode, period }: { mode: Game; period: Period }) {
  const quests = useStats<Quests>();
  const { names } = usePage();
  const paths = rankPaths(
    quests,
    useMovedPaths(useStatList<Quests>(`${period}.${mode}`)),
  );

  if (period !== "overall") {
    return (
      <StatList ticks>
        {paths.map((path) => (
          <StatLine key={path} path={path} color={doneColor} />
        ))}
      </StatList>
    );
  }

  return (
    <StatList>
      {paths.map((path) => (
        <StatLine
          key={path}
          path={path}
          name={`${doneColor(countAt(quests, path))}${names[path]}`}
          color="§f"
        />
      ))}
    </StatList>
  );
}

function Page({ mode, period }: { mode: Mode; period?: string }) {
  const at = toPeriod(period);
  if (mode === "overall") return <Games period={at} />;
  return <GameQuests mode={mode} period={at} />;
}

export const QUESTS_PAGE: StatsGame<Quests, Mode> = {
  Overview,
  Page,
  heading: gameHeading,
  level: () => null,
  record: () => null,
};
