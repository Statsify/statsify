/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { GameShell, type Level } from "~/features/game/game-page";
import { CompareShell } from "~/features/compare/compare-page";
import {
  type GameContent,
  type GameFrame,
  type GameStatsPage,
  type Heading,
  STATS_GAMES,
  gameContentQuery,
} from "~/features/game/game-data";
import {
  SessionLevelBar,
  type StatsGame,
  StatsContext,
  type StatsPage,
  getStatValue,
  readStat,
  shareContent,
} from "./parts";
import { use, useMemo } from "react";
import { levelProgression } from "@statsify/util/util";
import { useSuspenseQuery } from "@tanstack/react-query";

// Each game's stats are their own type, and the API checks the mode.
type AnyStatsGame = StatsGame<any, string>;

const GAMES: Record<(typeof STATS_GAMES)[number], () => Promise<AnyStatsGame>> =
  {
    arcade: () => import("./arcade").then(({ ARCADE_PAGE }) => ARCADE_PAGE),
    arenabrawl: () =>
      import("./arenabrawl").then(({ ARENA_BRAWL_PAGE }) => ARENA_BRAWL_PAGE),
    bedwars: () => import("./bedwars").then(({ BEDWARS_PAGE }) => BEDWARS_PAGE),
    blitzsg: () => import("./blitzsg").then(({ BLITZSG_PAGE }) => BLITZSG_PAGE),
    buildbattle: () =>
      import("./buildbattle").then(
        ({ BUILD_BATTLE_PAGE }) => BUILD_BATTLE_PAGE,
      ),
    challenges: () =>
      import("./challenges").then(({ CHALLENGES_PAGE }) => CHALLENGES_PAGE),
    copsandcrims: () =>
      import("./copsandcrims").then(
        ({ COPS_AND_CRIMS_PAGE }) => COPS_AND_CRIMS_PAGE,
      ),
    duels: () => import("./duels").then(({ DUELS_PAGE }) => DUELS_PAGE),
    megawalls: () =>
      import("./megawalls").then(({ MEGAWALLS_PAGE }) => MEGAWALLS_PAGE),
    murdermystery: () =>
      import("./murdermystery").then(
        ({ MURDER_MYSTERY_PAGE }) => MURDER_MYSTERY_PAGE,
      ),
    paintball: () =>
      import("./paintball").then(({ PAINTBALL_PAGE }) => PAINTBALL_PAGE),
    parkour: () => import("./parkour").then(({ PARKOUR_PAGE }) => PARKOUR_PAGE),
    pit: () => import("./pit").then(({ PIT_PAGE }) => PIT_PAGE),
    quake: () => import("./quake").then(({ QUAKE_PAGE }) => QUAKE_PAGE),
    quests: () => import("./quests").then(({ QUESTS_PAGE }) => QUESTS_PAGE),
    skywars: () => import("./skywars").then(({ SKYWARS_PAGE }) => SKYWARS_PAGE),
    smashheroes: () =>
      import("./smashheroes").then(
        ({ SMASH_HEROES_PAGE }) => SMASH_HEROES_PAGE,
      ),
    speeduhc: () =>
      import("./speeduhc").then(({ SPEED_UHC_PAGE }) => SPEED_UHC_PAGE),
    tntgames: () =>
      import("./tntgames").then(({ TNT_GAMES_PAGE }) => TNT_GAMES_PAGE),
    turbokartracers: () =>
      import("./turbokartracers").then(
        ({ TURBO_KART_RACERS_PAGE }) => TURBO_KART_RACERS_PAGE,
      ),
    uhc: () => import("./uhc").then(({ UHC_PAGE }) => UHC_PAGE),
    vampirez: () =>
      import("./vampirez").then(({ VAMPIREZ_PAGE }) => VAMPIREZ_PAGE),
    walls: () => import("./walls").then(({ WALLS_PAGE }) => WALLS_PAGE),
    warlords: () =>
      import("./warlords").then(({ WARLORDS_PAGE }) => WARLORDS_PAGE),
    woolgames: () =>
      import("./woolgames").then(({ WOOL_GAMES_PAGE }) => WOOL_GAMES_PAGE),
  };

// Code, kept once loaded as any import is, not data.
const loading = new Map<string, Promise<AnyStatsGame>>();
const loaded = new Map<string, AnyStatsGame>();

export function loadStatsGame(key: string): Promise<AnyStatsGame> {
  const game = STATS_GAMES.find((name) => name === key);
  if (!game) throw new Error(`The site has no page for ${key}`);

  const pending = loading.get(game);
  if (pending) return pending;

  // A failed import is dropped, so the next render or retry imports it again.
  const promise = GAMES[game]().then(
    (page) => {
      loaded.set(game, page);
      return page;
    },
    (error: unknown) => {
      loading.delete(game);
      throw error;
    },
  );
  loading.set(game, promise);
  return promise;
}

const useStatsGame = (key: string) =>
  loaded.get(key) ?? use(loadStatsGame(key));

function useSharedContent(game: string) {
  const { data } = useSuspenseQuery(gameContentQuery(game));
  return useMemo(() => shareContent(data), [data]);
}

const RECORD = ["wins", "losses", "wlr"] as const;

function getRecord(game: AnyStatsGame, page: GameStatsPage) {
  const place = game.record(page.mode, page.submode);
  if (place === null) return [];
  return RECORD.map((stat) => ({
    path: place ? `${place}.${stat}` : stat,
  })).filter(({ path }) => readStat(page.stats, path) !== undefined);
}

function getHeading(game: AnyStatsGame, page: GameFrame): Heading {
  const mode = page.modes.find(({ key }) => key === page.mode)?.name;
  const submode = page.submodes.find(({ key }) => key === page.submode)?.name;

  return {
    word: "game.stats",
    mode:
      page.modes.length > 1 ? `${mode}${submode ? ` ${submode}` : ""}` : null,
    ...game.heading?.(page),
    ...(page.session && { word: "game.session" }),
  };
}

function getLevel(game: AnyStatsGame, page: StatsPage): Level | null {
  const level = game.level(page.stats, page.mode);
  if (!level) return null;

  const {
    key,
    label = "stats.level",
    progress = "stats.progression.exp",
    progression,
    ...text
  } = level;
  return {
    label,
    ...text,
    progression: levelProgression(progression),
    progress,
    leaderboard: page.ranked.has(key) ? `stats.${page.game.key}.${key}` : null,
  };
}

export function StatsView({ page }: { page: GameStatsPage }) {
  const game = useStatsGame(page.game.key);
  const shown = { ...page, ...useSharedContent(page.game.key) };
  const level =
    !page.session || game.sessionProgression ? getLevel(game, shown) : null;

  return (
    <StatsContext
      value={{ kind: page.session ? "session" : "player", page: shown }}
    >
      <GameShell
        page={page}
        heading={getHeading(game, page)}
        level={page.session ? null : level}
        overview={
          game.Overview && (
            <game.Overview mode={page.mode} period={page.period} />
          )
        }
      >
        <game.Page
          mode={page.mode}
          submode={page.submode}
          period={page.period}
        />
        {page.session && level && <SessionLevelBar level={level} />}
      </GameShell>
    </StatsContext>
  );
}

export function StatsCompareView({
  a,
  b,
}: {
  a: GameStatsPage;
  b: GameStatsPage;
}) {
  const game = useStatsGame(a.game.key);
  const content = useSharedContent(a.game.key);
  const first = { ...a, ...content };
  const second = { ...b, ...content };
  const levels: [string | undefined, string | undefined] = [
    getLevel(game, first)?.current,
    getLevel(game, second)?.current,
  ];

  return (
    <StatsContext value={{ kind: "compare", a: first, b: second }}>
      <CompareShell a={a} b={b} heading={getHeading(game, a)} levels={levels}>
        {game.Overview && <game.Overview mode={a.mode} period={a.period} />}
        <game.Page mode={a.mode} submode={a.submode} period={a.period} />
      </CompareShell>
    </StatsContext>
  );
}

export const statsHeading = async (page: GameStatsPage): Promise<Heading> =>
  getHeading(await loadStatsGame(page.game.key), page);

export async function statsHeadline(
  player: GameStatsPage,
  content: GameContent,
) {
  const game = await loadStatsGame(player.game.key);
  const page = { ...player, ...shareContent(content) };
  const level = getLevel(game, page);
  const cells = getRecord(game, page).map((stat) => getStatValue(stat, page));
  return {
    heading: getHeading(game, page),
    level: level && { label: level.label, value: level.current },
    cells,
  };
}

export async function statsHeadlinePairs(
  a: GameStatsPage,
  b: GameStatsPage,
  content: GameContent,
) {
  const game = await loadStatsGame(a.game.key);
  const shared = shareContent(content);
  const [first, second] = [
    { ...a, ...shared },
    { ...b, ...shared },
  ];
  const pairs = getRecord(game, a).map((stat) => ({
    a: getStatValue(stat, first),
    b: getStatValue(stat, second),
  }));
  return { heading: getHeading(game, a), pairs };
}
