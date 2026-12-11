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
import type { ReadJson } from "./neu.ts";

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

export function readNeuStats(stats: Record<string, number>) {
  const values: StatValue[] = [];
  for (const [id, value] of Object.entries(stats)) {
    const stat = parseStatName(prettify(id));
    if (stat) values.push({ stat, value });
  }

  return sumStatValues(values);
}

// A slayer level gives the stats of the highest bonus key at or under it.
function toLevelStats(table: APIData, levels: number) {
  const stats: Record<string, number>[] = [];
  let current: Record<string, number> = {};
  for (let level = 1; level <= levels; level++) {
    if (table[level]) current = readNeuStats(table[level]);
    stats.push(current);
  }

  return stats;
}

export async function readStats(readJson: ReadJson, skills: APIData) {
  const [misc, bonuses, leveling] = await Promise.all([
    readJson("constants/misc.json"),
    readJson("constants/bonuses.json"),
    readJson("constants/leveling.json"),
  ]);

  return {
    base: readNeuStats(misc.base_stats),
    skills: Object.fromEntries(
      Object.entries<APIData>(skills).map(([id, { levels }]) => [
        id.toLowerCase(),
        levels.map(({ unlocks = [] }: APIData) =>
          sumStatValues(
            unlocks.flatMap((line: string) => parseStatRewards(normalizeItemText(line)))
          )
        ),
      ])
    ),
    slayers: Object.fromEntries(
      Object.entries<APIData>(bonuses.bonus_stats)
        .filter(([id]) => id.startsWith("slayer_"))
        .map(([id, table]) => {
          const boss = id.slice("slayer_".length);
          return [boss, toLevelStats(table, leveling.slayer_xp[boss].length)];
        })
    ),
    pet_score: Object.fromEntries(
      Object.entries<APIData>(bonuses.pet_rewards)
        .filter(([, { magic_find }]) => magic_find)
        .map(([score, { magic_find }]) => [score, magic_find])
    ),
  };
}
