/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  BRACKET_MAP,
  PRESTIGE_SCHEMES,
  PRESTIGE_STARS,
  RATIOS,
  RATIO_STATS,
  STAR_MAP,
  getBedWarsExpReq,
  getIntendedFormattedLevel,
} from "@statsify/schemas";
import { catalogStats } from "./leaderboards.js";
import { findScore, prettify } from "@statsify/util";
import type {
  Glossary,
  GlossaryEntry,
  LeaderboardGroup,
  PrestigeSheet,
} from "@statsify/contract";
import type { Stat } from "@statsify/catalog";

// An entry lists these games first, as the site's game list does.
const FIRST_GAMES = ["bedwars", "skywars", "duels"];

const LABEL_PARAMS: Record<string, Record<string, string>> = {
  "stats.tier": { tier: "I–III" },
};

const RATIO_PARTS = Object.fromEntries(
  RATIO_STATS.map(([numerator, denominator, key, , multiplier = 1]) => [
    key,
    { numerator, denominator, multiplier },
  ]),
);

export function buildGlossary(groups: LeaderboardGroup[]): Glossary {
  const shown = [...catalogStats().values()].filter(
    (stat) => stat.name === undefined,
  );
  const names = new Map(groups.map(({ key, name }) => [key, name]));
  const games = Object.fromEntries(
    [...new Set(shown.map(getStatGame))].map((game) => [
      game,
      names.get(game) ?? prettify(game),
    ]),
  );
  const built = [...Map.groupBy(shown, (stat) => stat.glossary)].map(
    ([key, stats]) => {
      const ratioStat = stats.find((stat) =>
        Object.hasOwn(RATIO_PARTS, getKeyName(stat)),
      );
      return {
        entry: buildGlossaryEntry(key, stats, games, ratioStat),
        ratio: ratioStat && getKeyName(ratioStat),
      };
    },
  );

  const ratios = built
    .filter(({ ratio }) => ratio)
    .toSorted((a, b) => RATIOS.indexOf(a.ratio!) - RATIOS.indexOf(b.ratio!))
    .map(({ entry }) => entry);
  const rest = built.filter(({ ratio }) => !ratio).map(({ entry }) => entry);
  const shared = rest
    .filter(({ games }) => games.length > 1)
    .toSorted((a, b) => b.games.length - a.games.length);
  const own = Map.groupBy(
    rest.filter(({ games }) => games.length === 1),
    ({ games }) => games[0].key,
  );

  return {
    games,
    groups: [
      { key: "ratios", entries: ratios },
      { key: "shared", entries: shared },
      ...[...own]
        .map(([key, entries]) => ({ key, entries }))
        .toSorted((a, b) => games[a.key].localeCompare(games[b.key])),
    ],
  };
}

const getStatGame = (stat: Stat) => stat.path.split(".")[1];

const getKeyName = (stat: Stat) =>
  stat.key.slice(stat.key.lastIndexOf(".") + 1);

const isRanked = (stat: Stat) =>
  Boolean(stat.leaderboard && !stat.leaderboard.hidden);

const gameOrder = (game: string) =>
  FIRST_GAMES.includes(game) ? FIRST_GAMES.indexOf(game) : FIRST_GAMES.length;

function buildGlossaryEntry(
  key: string,
  stats: Stat[],
  games: Record<string, string>,
  ratioStat: Stat | undefined,
): GlossaryEntry {
  const [{ label }] = stats;
  const boards = new Map<string, number>();

  for (const stat of stats) {
    const game = getStatGame(stat);
    boards.set(game, (boards.get(game) ?? 0) + (isRanked(stat) ? 1 : 0));
  }

  const boarded = stats.filter(isRanked);

  return {
    key,
    label,
    ...(LABEL_PARAMS[label] && { params: LABEL_PARAMS[label] }),
    color:
      stats
        .map(({ color }) => color)
        .find((color) => typeof color === "string") ?? null,
    games: [...boards]
      .map(([game, count]) => ({ key: game, boards: count }))
      .toSorted(
        (a, b) =>
          gameOrder(a.key) - gameOrder(b.key) ||
          b.boards - a.boards ||
          games[a.key].localeCompare(games[b.key]),
      ),
    board: boarded.length === 1 ? boarded[0].path : null,
    formula: ratioStat ? buildFormula(ratioStat) : null,
  };
}

function buildFormula(ratioStat: Stat): GlossaryEntry["formula"] {
  const { numerator, denominator, multiplier } =
    RATIO_PARTS[getKeyName(ratioStat)];
  const getFormulaLabel = (part: string) =>
    catalogStats().get(ratioStat.path.replace(/[^.]+$/, part))?.label ??
    `stats.${part}`;

  return {
    numerator: getFormulaLabel(numerator),
    denominator: getFormulaLabel(denominator),
    multiplier,
  };
}

const PRESTIGE_NAMES: Record<string, string> = {
  none: "Stone",
  x_ray: "X-Ray",
};

const PRESTIGE_LEVELS = 100;

export function buildPrestigeSheet(): PrestigeSheet {
  const levelExp = Array.from({ length: PRESTIGE_LEVELS }, (_, level) =>
    getBedWarsExpReq(level),
  );
  // The API doesn't depend on `@statsify/math`, so no `add` here.
  const prestigeExp = levelExp.reduce((sum, exp) => sum + exp, 0);
  // Every level from this one on takes the same EXP.
  const steadyLevel = levelExp.indexOf(levelExp.at(-1)!);

  return {
    prestiges: PRESTIGE_SCHEMES.map(({ req, scheme }) => ({
      level: req,
      name: PRESTIGE_NAMES[scheme] ?? prettify(scheme),
      formatted: getIntendedFormattedLevel(req),
      star: STAR_MAP[findScore(PRESTIGE_STARS, req).star],
      exp: (req / PRESTIGE_LEVELS) * prestigeExp,
    })),
    levelExp: levelExp.slice(0, steadyLevel + 1),
    stars: Object.entries(STAR_MAP).map(([key, glyph]) => ({
      key,
      name: prettify(key),
      glyph,
    })),
    brackets: Object.entries(BRACKET_MAP).map(([key, [open, close]]) => ({
      key,
      name: prettify(key),
      open,
      close,
    })),
  };
}
