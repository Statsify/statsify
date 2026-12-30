/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type FormatPrefixOptions,
  type GamePrefix,
  type GameTitle,
  createPrefixProgression,
  defaultPrefix,
  getFormattedPrefix,
} from "#prefixes";
import { type NumberSchema, type Ref, s } from "#definition/s";
import { ProgressionSchema } from "#progression";
import { findScore, findScoreIndex } from "@statsify/util";

type Score = Ref<NumberSchema>;

export const prefixProgression = (requirements: { req: number }[], score: Score) =>
  ProgressionSchema.computed((score) => createPrefixProgression(requirements, score), [score]);

export const prefixFields = (
  prefixes: GamePrefix[],
  options: Pick<FormatPrefixOptions, "abbreviation"> = {}
) => {
  const format = (score: number, prefix: Pick<FormatPrefixOptions, "skip" | "trueScore">) =>
    getFormattedPrefix({ prefixes, score, ...options, ...prefix });

  return {
    progression: (score: Score) => prefixProgression(prefixes, score),
    currentPrefix: (score: Score) => s.string().computed((score) => format(score, {}), [score]),
    naturalPrefix: (score: Score) =>
      s
        .string()
        .computed((score) => format(score, { trueScore: true }), [score])
        .default(defaultPrefix(prefixes, options)),
    nextPrefix: (score: Score) =>
      s.string().computed((score) => format(score, { skip: true }), [score]),
  };
};

export const prefixStats = <Scope>(
  prefix: ReturnType<typeof prefixFields>,
  score: (scope: Scope) => Score
) => ({
  progression(this: Scope) {
    return prefix.progression(score(this));
  },
  currentPrefix(this: Scope) {
    return prefix.currentPrefix(score(this));
  },
  naturalPrefix(this: Scope) {
    return prefix.naturalPrefix(score(this));
  },
  nextPrefix(this: Scope) {
    return prefix.nextPrefix(score(this));
  },
});

export const gameTitleFields = (titles: GameTitle[]) => ({
  title: (score: Score) =>
    s
      .string()
      .computed((score) => getFormattedPrefix({ prefixes: titles, score }), [score])
      .default(defaultPrefix(titles)),
  nextTitle: (score: Score) =>
    s
      .string()
      .computed((score) => getFormattedPrefix({ prefixes: titles, score, skip: true }), [score]),
  progression: (score: Score) => prefixProgression(titles, score),
});

export const titleLevelStats = (
  titleScores: { req: number; title: string }[],
  formatLevel: (level: number) => string
) =>
  s.fields({
    score: s.number().color("§b"),
    level() {
      return s
        .number()
        .computed((score) => findScoreIndex(titleScores, score) + 1, [this.score])
        .subtractInSessions()
        .default(1)
        .leaderboard(false);
    },
    levelFormatted() {
      return s.string().computed(formatLevel, [this.level]).default(formatLevel(1));
    },
    nextLevelFormatted() {
      return s.string().computed((level) => formatLevel(level + 1), [this.level]);
    },
    progression() {
      return prefixProgression(titleScores, this.score);
    },
    title() {
      return s
        .string()
        .computed((score) => findScore(titleScores, score).title, [this.score])
        .default(titleScores[0].title);
    },
  });
