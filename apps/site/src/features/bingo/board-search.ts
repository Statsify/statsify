/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { z } from "zod";

export const CATEGORIES = ["casual", "pvp", "classic"] as const;
export const DIFFICULTIES = ["easy", "hard"] as const;

/* eslint-disable-next-line unicorn/prefer-top-level-await --
 * zod's fallback value, not a promise */
const knownOrUndefined = <T extends z.ZodType>(schema: T) =>
  schema.optional().catch(undefined);

// A bad value such as `?difficulty=1` falls back to the default board.
export const BoardSearchSchema = z.object({
  category: knownOrUndefined(z.enum(CATEGORIES)),
  difficulty: knownOrUndefined(z.enum(DIFFICULTIES)),
});
