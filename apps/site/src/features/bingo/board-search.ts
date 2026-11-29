/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { Category, Difficulty } from "./boards";

export const CATEGORIES = ["casual", "pvp", "classic"] as const;
export const DIFFICULTIES = ["easy", "hard"] as const;

const known = <T extends string>(values: readonly T[], raw: unknown): T | undefined => values.find((value) => value === raw);

// A bad value such as `?difficulty=1` falls back to the default board, and zod would weigh on every first load.
export const validateBoardSearch = (search: Record<string, unknown>): { category?: Category; difficulty?: Difficulty } => ({
  category: known(CATEGORIES, search.category),
  difficulty: known(DIFFICULTIES, search.difficulty),
});
