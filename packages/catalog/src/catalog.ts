/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type ClassMetadata,
  type FieldMetadata,
  type GameId,
  type GameModes,
  METADATA_KEY,
  type Mode,
  Player,
  type PlayerStats,
  scanMetadata,
} from "@statsify/schemas";
import { type Constructor, prettify } from "@statsify/util";

type HexDigit =
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "a"
  | "b"
  | "c"
  | "d"
  | "e"
  | "f";

export type ColorCode = `§${HexDigit}` | `§#${string}`;

type ReadValue<T> = (value: unknown, parent: Record<string, unknown>) => T;

export interface StatEntry {
  color: ColorCode | ReadValue<ColorCode>;
  label?: string;
  glossary?: string;
  name?: string;
  // A cap may be another field in the same group, such as slumber.wallet.
  of?: string | number;
  format?: ReadValue<string>;
  // A zero with an unset label is excluded from leaderboard links.
  unset?: string;
  suffix?: string;
  trim?: boolean;
}

export const selection = (color: ColorCode): StatEntry => ({
  color,
  format: (value) => prettify(String(value)),
});

export const doneColor: ReadValue<ColorCode> = (value) =>
  Number(value) > 0 ? "§a" : "§c";

export interface Shape {
  // Nested modes use a dotted path such as bridge.doubles.
  modes: string[];
  stats: Record<string, StatEntry>;
}

export interface Game<M extends Mode[] = Mode[]> {
  key: keyof PlayerStats & string;
  id: GameId | null;
  modes: GameModes<M>;
  game: Record<string, StatEntry>;
  shapes: Shape[];
}

export interface Stat {
  key: string;
  // The player document path is also the leaderboard key.
  path: string;
  label: string;
  glossary: string;
  name?: string;
  color: StatEntry["color"];
  of?: string | number;
  leaderboard: {
    name: string;
    fieldName: string;
    sort: "ASC" | "DESC";
    hidden: boolean;
  } | null;
  // A catalog formatter overrides the field's leaderboard formatter.
  format?: ReadValue<string>;
  unset?: string;
  suffix?: string;
  trim?: boolean;
}

let fields: Map<string, FieldMetadata> | undefined;

export function playerFields(): Map<string, FieldMetadata> {
  fields ??= new Map(scanMetadata(Player));
  return fields;
}

export const numberFields = (prefix: string): string[] =>
  [...playerFields()]
    .filter(
      ([path, { type }]) =>
        path.startsWith(prefix) && type.type === Number && !type.array,
    )
    .map(([path]) => path);

// Keep declaration order for cards that preserve it when values tie.
export const childClasses = (ctor: Constructor) =>
  Object.entries(
    Reflect.getMetadata(METADATA_KEY, ctor.prototype) as ClassMetadata,
  )
    .filter(([, { type }]) => !type.primitive)
    .map(([key, { type }]) => [key, type.type] as const);

function field(path: string): FieldMetadata {
  const metadata = playerFields().get(path);
  if (!metadata)
    throw new Error(`${path} is not a field of the player document`);
  return metadata;
}

function resolve(key: string, base: string, entry: StatEntry): Stat {
  const path = `${base}.${key}`;
  const { leaderboard } = field(path);
  const of = typeof entry.of === "string" ? `${base}.${entry.of}` : entry.of;
  if (typeof of === "string") field(of);
  const formatter = leaderboard.formatter as
    | ((value: unknown) => string)
    | undefined;
  const label = entry.label ?? `stats.${key.slice(key.lastIndexOf(".") + 1)}`;

  return {
    key,
    path,
    label,
    glossary: entry.glossary ?? label.slice(label.lastIndexOf(".") + 1),
    name: entry.name,
    color: entry.color,
    of,
    leaderboard: leaderboard.enabled
      ? {
          name: leaderboard.name,
          fieldName: leaderboard.fieldName ?? "",
          sort: leaderboard.sort,
          hidden: leaderboard.hidden ?? false,
        }
      : null,
    format: entry.format ?? (formatter && ((value) => formatter(value))),
    unset: entry.unset,
    suffix: entry.suffix,
    trim: entry.trim,
  };
}

export const shapeAt = (game: Game, at: string): Shape | undefined =>
  game.shapes.find(({ modes }) => modes.includes(at));

export const shapeKeys = (game: Game, at: string): string[] =>
  Object.keys(shapeAt(game, at)?.stats ?? {});

function requireShape(game: Game, at: string): Shape {
  const shape = shapeAt(game, at);
  if (!shape) throw new Error(`${game.key} has no ${at} stats in the catalog`);
  return shape;
}

function registryMode(modes: Game["modes"], mode: string) {
  const found = modes.getModes().find(({ api }) => api === mode);
  if (!found) throw new Error(`The registry has no ${mode} mode`);
  return found;
}

export const modeName = (game: Game, mode: string): string =>
  registryMode(game.modes, mode).formatted;

export const getModeClasses = (modes: Game["modes"], mode: string): string[] =>
  registryMode(modes, mode)
    .submodes.map(({ api }) => api)
    .filter((submode) => submode !== "overall");

export function gameStats(game: Game): Stat[] {
  return Object.entries(game.game).map(([key, entry]) =>
    resolve(key, `stats.${game.key}`, entry),
  );
}

export function modeStats(game: Game, at: string): Stat[] {
  return Object.entries(requireShape(game, at).stats).map(([key, entry]) =>
    resolve(key, `stats.${game.key}.${at}`, entry),
  );
}

export function statAt(game: Game, at: string, key: string): Stat {
  const entry = at === "" ? game.game[key] : shapeAt(game, at)?.stats[key];
  if (!entry)
    throw new Error(
      `The catalog has no ${game.key}${at ? `.${at}` : ""}.${key}`,
    );
  return resolve(
    key,
    at === "" ? `stats.${game.key}` : `stats.${game.key}.${at}`,
    entry,
  );
}

// Later places override earlier ones when a card combines multiple modes.
export function cardColors(
  game: Game,
  ...at: string[]
): (key: string, value?: unknown, parent?: object) => ColorCode {
  const entries = new Map(
    [game.game, ...at.map((place) => requireShape(game, place).stats)].flatMap(
      (stats) => Object.entries(stats),
    ),
  );

  const deeper = (key: string) => {
    const dot = key.lastIndexOf(".");
    if (dot === -1) return undefined;
    const [below, stat] = [key.slice(0, dot), key.slice(dot + 1)];
    const places = [
      ...at.map((place) => `${place}.${below}`).toReversed(),
      below,
    ];
    return places
      .map((place) => shapeAt(game, place)?.stats[stat])
      .find(Boolean);
  };

  return (key, value, parent = {}) => {
    const color = (entries.get(key) ?? deeper(key))?.color;
    if (typeof color === "function" && value !== undefined)
      return color(value, parent as Record<string, unknown>);
    if (typeof color !== "string")
      throw new TypeError(
        `The catalog has no single color for ${game.key} ${key}`,
      );
    return color;
  };
}

export function allStats(game: Game): Stat[] {
  return [
    ...gameStats(game),
    ...game.shapes.flatMap(({ modes }) =>
      modes.flatMap((at) => modeStats(game, at)),
    ),
  ];
}

export function catalogPaths(game: Game): string[] {
  return allStats(game).map(({ path }) => path);
}
