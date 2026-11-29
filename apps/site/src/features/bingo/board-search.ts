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

// A hand check, since zod would weigh on every first load.
export const validateBoardSearch = (
  search: Record<string, unknown>,
): { category?: Category; difficulty?: Difficulty } => ({
  category: CATEGORIES.find((category) => category === search.category),
  difficulty: DIFFICULTIES.find(
    (difficulty) => difficulty === search.difficulty,
  ),
});
