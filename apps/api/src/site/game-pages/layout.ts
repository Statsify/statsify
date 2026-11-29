/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type Game,
  type Stat,
  allStats,
  modeName,
  playerFields,
  shapeKeys,
  statAt,
} from "@statsify/catalog";
import { freshness } from "../cooldown.js";
import { gameName, spaceJoinedNames } from "../names.js";
import type { GameContent, GameStats, GameStatsPage } from "@statsify/contract";
import type { Player, PlayerStats } from "@statsify/schemas";

export const selectedMode = (
  game: Game,
  stored: string,
  among: string[] = game.modes.getApiModes(),
): string | undefined => {
  const squashed = stored.toLowerCase().replaceAll(/[^a-z]/g, "");
  return among.find((mode) => mode.toLowerCase() === squashed);
};

export interface MostPlayedSpec {
  skip?: string[];
  among?: string[];
  // Spleef stores a separate total for each submode and none for Overall.
  place?: (mode: string) => string | string[];
  by?: Counted;
}

export interface ModeSpec {
  key: string;
  submodes?: { key: string; name: string }[];
  selected?: (stats: PlayerStats) => string | undefined;
  mostPlayed?: MostPlayedSpec;
  // Left off a session's page (BedWars' Challenges, Parkour's times).
  session?: false;
}

export const submodeOptions = (
  submodes: { api: string; formatted: string }[],
) => submodes.map(({ api, formatted }) => ({ key: api, name: formatted }));

export interface PageEntry {
  game: Game;
  name?: string;
  // Registry modes are used without submodes unless the page specifies them.
  modes?: ModeSpec[];
  selected?: (stats: PlayerStats) => string | undefined;
  modeNames?: Record<string, string>;
  periods?: (mode: string) => string[];
  // Count the period from the last fetch, which may be before the last reset.
  periodStart?: (period: string, at: number) => number | undefined;
  mostPlayed?: MostPlayedSpec;
  played?: (stats: PlayerStats) => boolean;
  lists?: Record<string, string[]>;
  unread?: string[];
}

export function pageModes(layout: PageEntry, session = false): ModeSpec[] {
  const modes: ModeSpec[] =
    layout.modes ?? layout.game.modes.getApiModes().map((key) => ({ key }));
  return session ? modes.filter((spec) => spec.session !== false) : modes;
}

export const read = (document: object, path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (value, key) => (value as Record<string, unknown> | undefined)?.[key],
      document,
    );

type Counted = NonNullable<GameStatsPage["modes"][number]["mostPlayed"]>;

// Use the first count that any candidate mode stores.
const COUNTS: [by: Counted, keys: string[]][] = [
  ["gamesPlayed", ["gamesPlayed"]],
  ["winsLosses", ["wins", "losses"]],
  ["wins", ["wins"]],
];

// A tie goes to the first mode in the registry's order.
function mostPlayed(
  player: Player,
  game: Game,
  modes: { key: string }[],
  spec: MostPlayedSpec,
) {
  const skip = ["overall", ...(spec.skip ?? [])];
  const competing = modes
    .map(({ key }) => key)
    .filter(
      (mode) => !skip.includes(mode) && (spec.among?.includes(mode) ?? true),
    );
  const places = (mode: string) => [spec.place?.(mode) ?? mode].flat();
  const stores = (place: string, keys: string[]) =>
    keys.every((key) => shapeKeys(game, place).includes(key));
  const count = COUNTS.find(([by, keys]) =>
    spec.by
      ? by === spec.by
      : competing.some((mode) =>
          places(mode).some((place) => stores(place, keys)),
        ),
  );
  if (!count) return;

  const [by, keys] = count;
  let most: { mode: string; played: number } | undefined;

  for (const mode of competing) {
    let played = 0;
    for (const place of places(mode).filter((place) => stores(place, keys))) {
      for (const key of keys) {
        const { path } = statAt(game, place, key);
        played += Number(read(player, path)) || 0;
      }
    }
    if (played > (most?.played ?? 0)) most = { mode, played };
  }

  return most && { mode: most.mode, by };
}

export function pageName(layout: PageEntry): string {
  if (layout.name) return layout.name;
  if (!layout.game.id)
    throw new Error(`${layout.game.key} has neither a name nor a game id`);
  return gameName(layout.game.id);
}

function pageFrame(
  player: Player,
  entry: PageEntry,
  mode: string,
  submode: string | undefined,
  session: boolean,
) {
  const { game } = entry;
  const modes = pageModes(entry, session);
  const modeSpec = modes.find(({ key }) => key === mode);
  if (!modeSpec) throw new Error(`${game.key} has no ${mode} page`);

  const name = (key: string) =>
    entry.modeNames?.[key] ?? spaceJoinedNames(modeName(game, key));
  const submodes = modeSpec.submodes ?? [];
  const sub = submodes.length > 0 ? (submode ?? submodes[0].key) : undefined;
  const selected = entry.selected?.(player.stats);
  const selectedSub = modeSpec.selected?.(player.stats);
  const most =
    entry.mostPlayed && mostPlayed(player, game, modes, entry.mostPlayed);
  const subMost =
    modeSpec.mostPlayed &&
    mostPlayed(player, game, submodes, {
      place: (key) => `${mode}.${key}`,
      ...modeSpec.mostPlayed,
    });

  return {
    uuid: player.uuid,
    username: player.username,
    displayName: player.displayName,
    game: { key: game.key, id: game.id, name: pageName(entry) },
    modes: modes.map(({ key }) => ({
      key,
      name: name(key),
      ...(key === selected && { selected: true }),
      ...(key === most?.mode && { mostPlayed: most.by }),
    })),
    mode,
    submodes: submodes.map((submode) => ({
      ...submode,
      ...(submode.key === selectedSub && { selected: true }),
      ...(submode.key === subMost?.mode && { mostPlayed: subMost.by }),
    })),
    submode: sub ?? null,
    ...freshness(player),
  };
}

function pagePeriod(
  entry: PageEntry,
  mode: string,
  period: string | undefined,
  updatedAt: number,
  session: boolean,
) {
  const periods = entry.periods?.(mode) ?? [];
  const shown = periods.length > 0 ? (period ?? periods[0]) : undefined;
  if (shown !== undefined && !periods.includes(shown))
    throw new Error(`${entry.game.key} has no ${mode} ${shown} page`);
  const start =
    shown === undefined ? undefined : entry.periodStart?.(shown, updatedAt);

  return {
    ...(!session &&
      shown !== undefined && { periods: [...periods], period: shown }),
    ...(!session &&
      start !== undefined && { window: { start, end: updatedAt } }),
  };
}

export function buildStatsPage(
  player: Player,
  entry: PageEntry,
  mode: string,
  submode?: string,
  period?: string,
  { session = false }: { session?: boolean } = {},
): Omit<GameStatsPage, "games"> {
  const { game, unread = [] } = entry;
  const read = Object.entries(player.stats[game.key]).filter(
    ([key]) => !unread.includes(key),
  );
  const stats = Object.fromEntries(read) as GameStats;
  const frame = pageFrame(player, entry, mode, submode, session);
  return {
    ...frame,
    ...pagePeriod(entry, mode, period, frame.updatedAt, session),
    stats,
  };
}

export function buildGameContent({ game, lists = {} }: PageEntry): GameContent {
  const prefix = `stats.${game.key}.`;
  const below = (path: string) => path.slice(prefix.length);
  const named = allStats(game).filter(
    (stat): stat is Stat & { name: string } => stat.name !== undefined,
  );
  return {
    ranked: [...playerFields()]
      .filter(
        ([path, { leaderboard }]) =>
          path.startsWith(prefix) && leaderboard.enabled,
      )
      .map(([path]) => below(path)),
    names: Object.fromEntries(
      named.map(({ path, name }) => [below(path), spaceJoinedNames(name)]),
    ),
    lists,
  };
}
