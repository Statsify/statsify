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

export const UuidSchema = z.string().min(32).max(36);
export const HypixelUsernameSchema = z.string().min(1).max(16);

export const DiscordIdSchema = z
  .string()
  .min(17)
  .max(20)
  .regex(/^\d{17,20}$/);

// guild name is optional hence 0 length
const GuildNameSchema = z
  .string()
  .min(0)
  .max(32)
  .regex(/^[A-Za-z0-9_'# ]{0,32}$/);

const GuildIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/);

export const PlayerSearchBy = {
  Id: "ID",
  Name: "NAME",
} as const;

export type PlayerSearchBy = (typeof PlayerSearchBy)[keyof typeof PlayerSearchBy];

export const PlayerInputSchema = z.union([
  UuidSchema.transform((id) => ({ kind: PlayerSearchBy.Id, id })),
  HypixelUsernameSchema.transform((name) => ({ kind: PlayerSearchBy.Name, name })),
]);

export type PlayerInput = z.infer<typeof PlayerInputSchema>;

export const GuildSearchBy = {
  ID: "ID",
  NAME: "NAME",
  PLAYER: "PLAYER",
} as const;

export type GuildSearchBy = (typeof GuildSearchBy)[keyof typeof GuildSearchBy];

export const GuildInputSchema = z.discriminatedUnion("by", [
  z.object({ by: z.literal(GuildSearchBy.ID), slug: GuildIdSchema }),
  z.object({ by: z.literal(GuildSearchBy.NAME), slug: GuildNameSchema }),
  z.object({ by: z.literal(GuildSearchBy.PLAYER), slug: PlayerInputSchema }),
]);

export type GuildInput = z.infer<typeof GuildInputSchema>;

export const UserSearchBy = {
  DiscordId: "DISCORD_ID",
  Uuid: "UUID",
} as const;

export const UserInputSchema = z.union([
  UuidSchema.transform((id) => ({ kind: UserSearchBy.Uuid, id })),
  DiscordIdSchema.transform((id) => ({ kind: UserSearchBy.DiscordId, id })),
]);

export type UserInput = z.infer<typeof UserInputSchema>;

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
