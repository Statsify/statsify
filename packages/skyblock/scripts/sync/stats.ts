/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { add, roundTo } from "@statsify/math";
import { normalizeItemText, parseStatName, parseStatRewards } from "#lore";
import { prettify, type APIData } from "@statsify/util";
import type { PlayerStat, StatValue } from "#types";

// Rounding to 4 places drops the float noise of running totals.
export function sumStatValues(values: StatValue[]) {
  const totals: Partial<Record<PlayerStat, number>> = {};

  for (const { stat, value } of values) {
    totals[stat] = add(totals[stat] ?? 0, value);
  }

  return Object.fromEntries(
    Object.entries(totals)
      .filter(([, value]) => value !== 0)
      .map(([stat, value]) => [stat, roundTo(value, 4)])
  );
}

// The wiki gives players and pets no base Magic Find, though NEU still lists some.
export function readNeuStats(stats: Record<string, number>) {
  const values: StatValue[] = [];

  for (const [id, value] of Object.entries(stats)) {
    const stat = parseStatName(prettify(id));
    if (stat && stat !== "magic_find") values.push({ stat, value });
  }

  return sumStatValues(values);
}

const readLevelStats = ({ unlocks = [] }: APIData) =>
  sumStatValues(unlocks.flatMap((line: string) => parseStatRewards(normalizeItemText(line))));

// The wiki's Pet Score Magic Find steps past the last one NEU lists.
const WIKI_PET_SCORE_STEPS = { 375: 11, 450: 12, 500: 13 };

export function readStats({
  baseStats,
  bonuses,
  skills,
}: Record<"baseStats" | "bonuses" | "skills", APIData>) {
  const skillStats: APIData = {};

  for (const [id, { levels }] of Object.entries<APIData>(skills)) {
    skillStats[id.toLowerCase()] = levels.map(readLevelStats);
  }

  const petScore: APIData = {};

  for (const [score, { magic_find }] of Object.entries<APIData>(bonuses.pet_rewards)) {
    if (magic_find) petScore[score] = magic_find;
  }

  return {
    base: readNeuStats(baseStats),
    skills: skillStats,
    pet_score: { ...petScore, ...WIKI_PET_SCORE_STEPS },
  };
}
