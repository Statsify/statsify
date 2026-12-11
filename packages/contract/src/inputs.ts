/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { getLeaderboardFields } from "@statsify/schemas";
import { z } from "zod";
import type { Constructor } from "@statsify/util";

const UuidSchema = z.string().min(32).max(36);
const HypixelUsernameSchema = z.string().min(1).max(16);
const DiscordIdSchema = z
  .string()
  .min(17)
  .max(20)
  .regex(/^\d{17,20}$/);
// Guild Name is optional: ^[A-Za-z0-9_'# ]{1,32}$
const GuildNameSchema = z
  .string()
  .min(0)
  .max(32)
  .regex(/^[A-Za-z0-9_'# ]{0,32}$/);
const GuildIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/);

export const PlayerSearchBy = {
  ID: "ID",
  NAME: "NAME",
} as const;

export type PlayerSearchBy = (typeof PlayerSearchBy)[keyof typeof PlayerSearchBy];

export const PlayerSlug = z.union([
  UuidSchema.transform((id) => ({ kind: PlayerSearchBy.ID, id })),
  HypixelUsernameSchema.transform((name) => ({ kind: PlayerSearchBy.NAME, name })),
]);

export const GuildSearchBy = {
  ID: "ID",
  NAME: "NAME",
  PLAYER: "PLAYER",
} as const;

export type GuildSearchBy = (typeof GuildSearchBy)[keyof typeof GuildSearchBy];

export const GuildInput = z.discriminatedUnion("by", [
  z.object({ by: z.literal(GuildSearchBy.ID), slug: GuildIdSchema }),
  z.object({ by: z.literal(GuildSearchBy.NAME), slug: GuildNameSchema }),
  z.object({ by: z.literal(GuildSearchBy.PLAYER), slug: PlayerSlug }),
]);

export const CacheLevel = {
  CACHE: "CACHE",
  CACHE_ONLY: "CACHE_ONLY",
  LIVE: "LIVE",
} as const;

export type CacheLevel = (typeof CacheLevel)[keyof typeof CacheLevel];

export const CacheLevelSchema = z.enum(CacheLevel).default(CacheLevel.CACHE);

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
