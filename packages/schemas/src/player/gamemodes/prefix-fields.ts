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
import { findScoreIndex } from "@statsify/util";

type Score = Ref<NumberSchema>;

/** Progress from the requirement the score last reached to the next one */
export const prefixProgression = (requirements: { req: number }[], score: Score) =>
  ProgressionSchema.computed((score) => createPrefixProgression(requirements, score), [score]);

/** The fields a game with prefixes computes from the score that earns them */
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

/** The fields a game with titles, like Warlords' "Recruit", computes from the score that earns them */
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

/** The fields a game whose level is the index of the title its score reached computes */
export const titleLevelFields = (
  titleScores: { req: number; title: string }[],
  formatLevel: (level: number) => string
) => {
  const levelIndex = (score: number) => findScoreIndex(titleScores, score);

  return {
    level: (score: Score) =>
      s
        .number()
        .computed((score) => levelIndex(score) + 1, [score])
        .subtractInSessions()
        .default(1)
        .leaderboard(false),
    levelFormatted: (level: Score) =>
      s.string().computed(formatLevel, [level]).default(formatLevel(1)),
    nextLevelFormatted: (level: Score) =>
      s.string().computed((level) => formatLevel(level + 1), [level]),
    progression: (score: Score) => prefixProgression(titleScores, score),
    title: (score: Score) =>
      s
        .string()
        .computed((score) => titleScores[levelIndex(score)].title, [score])
        .default(titleScores[0].title),
  };
};
