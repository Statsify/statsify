/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { CacheLevel } from "@statsify/api-client";
import { getLeaderboardFields } from "@statsify/schemas";
import { z } from "zod";
import type { Constructor } from "@statsify/util";

export const PlayerInput = z.object({
  player: z.string().min(1).max(36).meta({
    example: "j4cobi",
    description: "The player's username or uuid",
  }),
});

export const UuidInput = z.object({ uuid: z.string().min(32).max(36) });

// Texture URLs drop a hash's leading zeros.
export const TextureHash = z.string().regex(/^[\da-f]{1,64}$/);

export const CacheInput = z.object({
  cache: z.enum(CacheLevel).meta({ id: "CacheLevel" }).default(CacheLevel.CACHE).meta({
    example: CacheLevel.CACHE,
    description: "Describes whether to return live data or cached data.",
  }),
});

export const leaderboardField = (constructor: Constructor<unknown>) =>
  z.enum(
    getLeaderboardFields(constructor).map(([key]) => key),
    {
      error: (issue) =>
        issue.input === undefined
          ? "Required"
          : `unknown leaderboard field: ${JSON.stringify(issue.input)}`,
    }
  );

export const leaderboardFields = (constructor: Constructor<unknown>) =>
  z
    .array(leaderboardField(constructor))
    .refine((fields) => new Set(fields).size === fields.length, "duplicate leaderboard field");
