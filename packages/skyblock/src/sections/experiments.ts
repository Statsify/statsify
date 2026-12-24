/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { add } from "@statsify/math";
import type { APIData } from "@statsify/util";

// The API's names for Superpairs, Chronomatron and Ultrasequencer.
const EXPERIMENTS = ["pairings", "simon", "numbers"] as const;

type Experiment = (typeof EXPERIMENTS)[number];

export interface ExperimentsSection {
  games: { game: Experiment; bonusClicks: number; claims: number; bestScore: number }[];
  serums: number;
}

// The API numbers tiers from 0, and Ultrasequencer's from 1.
const TIERS = Array.from({ length: 6 }, (_, tier) => tier);

export function getExperiments(member: APIData): ExperimentsSection | null {
  const raw = member.experimentation ?? {};
  const serums = raw.serums_drank ?? 0;

  const games = EXPERIMENTS.map((game) => {
    const data = raw[game] ?? {};
    return {
      game,
      bonusClicks: data.bonus_clicks ?? 0,
      claims: add(...TIERS.map((tier) => data[`claims_${tier}`])),
      bestScore: Math.max(0, ...TIERS.map((tier) => data[`best_score_${tier}`] ?? 0)),
    };
  });

  const started =
    serums > 0 ||
    games.some(
      ({ bonusClicks, claims, bestScore }) => bonusClicks > 0 || claims > 0 || bestScore > 0
    );

  return started ? { games, serums } : null;
}
