/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { z } from "zod";
import type { Category, Difficulty } from "./boards";

export const CATEGORIES = ["casual", "pvp", "classic"] as const;
export const DIFFICULTIES = ["easy", "hard"] as const;

// The eager route chunk imports this file, so it takes only types from boards.
export const FormattedCategories: Record<Category, string> = {
  casual: "Casual",
  classic: "Classic",
  pvp: "PvP",
};

export const CATEGORY_ICONS: Record<Category, string> = {
  casual: "/icons/slime-ball.png",
  pvp: "/icons/ender-eye.png",
  classic: "/icons/snowball.png",
};

export const DIFFICULTY_COLORS: Record<
  Difficulty,
  { text: string; tab: string }
> = {
  easy: {
    text: "text-mc-green",
    tab: "text-mc-green/50 aria-pressed:text-mc-green",
  },
  hard: { text: "text-mc-red", tab: "text-mc-red/50 aria-pressed:text-mc-red" },
};

/* eslint-disable-next-line unicorn/prefer-top-level-await --
 * zod's fallback value, not a promise */
const knownOrUndefined = <T extends z.ZodType>(schema: T) =>
  schema.optional().catch(undefined);

// A bad value such as `?difficulty=1` falls back to the default board.
export const BoardSearchSchema = z.object({
  category: knownOrUndefined(z.enum(CATEGORIES)),
  difficulty: knownOrUndefined(z.enum(DIFFICULTIES)),
});
