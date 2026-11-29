/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { EVENT_TYPES, type GameId, Player, getLeaderboardFields, getLeaderboardNames } from "@statsify/schemas";
import { GAMES, type Stat, allStats, modeName } from "@statsify/catalog";
import { gameName, siteName } from "./names.js";
import { prettify, removeFormatting } from "@statsify/util";
import type { LeaderboardColumn, LeaderboardGame, LeaderboardGroup } from "@statsify/contract";

let catalog: Map<string, Stat> | undefined;

export function catalogStats(): Map<string, Stat> {
  catalog ??= new Map(
    Object.values(GAMES)
      .flatMap((game) => allStats(game))
      .map((stat) => [stat.path, stat])
  );

  return catalog;
}

export function leaderboardColumn(field: string, name: string): LeaderboardColumn {
  const stat = catalogStats().get(field);
  return { field, name: siteName(name), label: stat?.label ?? null, color: typeof stat?.color === "string" ? stat.color : null };
}

const catalogLabel = (field: string): string | undefined => catalogStats().get(field)?.label;

export const catalogGlossary = (field: string): string | null => catalogStats().get(field)?.glossary ?? null;

function nameBelow(field: string, level: number, levelName: string | null): string {
  const names = getLeaderboardNames(Player, field);
  const below = removeFormatting(siteName(names.slice(level + 1).filter(Boolean).join(" ")));
  // Duels leave BedWars and Spleef unnamed so Bed Rush and Bow Spleef don't repeat them, and name the levels below
  // for them instead ("BedWars Overall").
  return !names[level] && levelName && below.startsWith(`${levelName} `) ? below.slice(levelName.length + 1) : below;
}

export function leaderboardGame({ leaderboards, ...group }: LeaderboardGroup): LeaderboardGame {
  const game = GAMES[group.key];
  const modes = new Map<string, LeaderboardGame["modes"][number]>([["", { key: "", name: null, leaderboards: [] }]]);

  for (const api of indexModeKeys(group.key)) {
    const name = api === EVENTS ? "Events" : removeFormatting(siteName(modeName(game, api)));
    modes.set(api, { key: api, name, leaderboards: [] });
  }

  for (const { field } of leaderboards) {
    const mode = modes.get(modeKey(field, (key) => modes.has(key)))!;
    const level = mode.key ? field.split(".").indexOf(mode.key, 2) : 1;
    mode.leaderboards.push({ field, name: nameBelow(field, level, mode.name) });
  }

  modes.get(EVENTS)?.leaderboards.sort((a, b) => eventOrder(a.field) - eventOrder(b.field));

  return { ...group, modes: [...modes.values()].filter((mode) => mode.leaderboards.length > 0) };
}

const EVENTS = "events";

// General's seasonal events get a list of their own beside its modes.
function indexModeKeys(key: string): string[] {
  const modes = GAMES[key]?.modes.getModes().map(({ api }) => api) ?? [];
  return key === "general" ? [...modes, EVENTS] : modes;
}

// Newest first, as `EVENT_TYPES` lists them, then the undated Silver.
function eventOrder(field: string): number {
  const index = EVENT_TYPES.findIndex(({ key }) => field.startsWith(`stats.general.events.${key}.`));
  return index === -1 ? EVENT_TYPES.length : index;
}

function modeKey(field: string, isMode: (key: string) => boolean): string {
  // Quests keep each game's boards below the period (`stats.quests.overall.ARCADE.total`).
  const [first, second] = field.split(".").slice(2, -1);
  const key = first === "overall" && second && isMode(second) ? second : first;
  return key && isMode(key) ? key : "";
}

export function leaderboardIndex(field: string): { key: string; mode: string } | undefined {
  const [root, key] = field.split(".");
  if (root !== "stats" || !key) return;
  const modes = new Set(indexModeKeys(key));
  return { key, mode: modeKey(field, (mode) => modes.has(mode)) };
}

type GroupNames = Pick<LeaderboardGroup, "game" | "formatted">;

const gameGroup = (game: GameId): GroupNames => ({ game, formatted: gameName(game) });

/** A group that isn't a game's, so it has no colors. */
const otherGroup = (name: string): GroupNames => ({ game: null, formatted: name });

/** `PlayerStats` keys → the leaderboard group they belong to: each catalog game's, and General's. */
export const LEADERBOARD_GROUPS: Record<string, GroupNames> = {
  general: gameGroup("GENERAL"),
  ...Object.fromEntries(Object.values(GAMES).map(({ key, id }) => [key, id ? gameGroup(id) : otherGroup(prettify(key))])),
};

/** Every enabled player leaderboard, grouped by the `stats.<game>` it lives under. Static metadata. */
export function buildLeaderboardGroups(): LeaderboardGroup[] {
  const groups = new Map<string, LeaderboardGroup>();

  for (const [field, { leaderboard }] of getLeaderboardFields(Player)) {
    const [root, statsKey] = field.split(".");
    if (root !== "stats" || !statsKey) continue;

    let group = groups.get(statsKey);

    if (!group) {
      group = { key: statsKey, ...(LEADERBOARD_GROUPS[statsKey] ?? otherGroup(statsKey)), leaderboards: [] };
      groups.set(statsKey, group);
    }

    const label = catalogLabel(field);
    group.leaderboards.push({
      field,
      name: removeFormatting(siteName(leaderboard.name)),
      ...(label && { label }),
      ...(leaderboard.enabled && leaderboard.aliases.length > 0 && { aliases: leaderboard.aliases }),
    });
  }

  return [...groups.values()];
}
