/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { z } from "zod";

export const CategorySchema = z.enum(["casual", "pvp", "classic"]);
export const DifficultySchema = z.enum(["easy", "hard"]);

// The route's eager chunk imports this file, so it must not import `boards.ts`.
export const FormattedCategories: Record<z.infer<typeof CategorySchema>, string> = {
  casual: "Casual",
  classic: "Classic",
  pvp: "PvP",
};

export const CATEGORY_ICONS: Record<z.infer<typeof CategorySchema>, string> = {
  casual: "/icons/slime-ball.png",
  pvp: "/icons/ender-eye.png",
  classic: "/icons/snowball.png",
};

// eslint-disable-next-line unicorn/prefer-top-level-await -- zod's fallback value, not a promise
const knownOrUndefined = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);

// A bad value such as `?difficulty=1` falls back to the default board.
export const BoardSearchSchema = z.object({
  category: knownOrUndefined(CategorySchema),
  difficulty: knownOrUndefined(DifficultySchema),
});
