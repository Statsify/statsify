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

export const UuidSchema = z
  .string()
  .min(32)
  .max(36)
  .regex(/^[0-9a-f]{8}-?[0-9a-f]{4}-?4[0-9a-f]{3}-?[89ab][0-9a-f]{3}-?[0-9a-f]{12}$/)
  .transform((id) => id.replaceAll("-", ""));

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
  Id: "ID",
  Name: "NAME",
  Player: "PLAYER",
} as const;

export type GuildSearchBy = (typeof GuildSearchBy)[keyof typeof GuildSearchBy];

export const GuildInputSchema = z.discriminatedUnion("by", [
  z
    .object({ by: z.literal(GuildSearchBy.Id), slug: GuildIdSchema })
    .transform(({ slug }) => ({ kind: GuildSearchBy.Id, id: slug })),
  z
    .object({ by: z.literal(GuildSearchBy.Name), slug: GuildNameSchema })
    .transform(({ slug }) => ({ kind: GuildSearchBy.Name, name: slug })),
  z
    .object({ by: z.literal(GuildSearchBy.Player), slug: PlayerInputSchema })
    .transform(({ slug }) => ({ kind: GuildSearchBy.Player, slug })),
]);

export type GuildInput = z.infer<typeof GuildInputSchema>;

export const HydratedGuildInputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal(GuildSearchBy.Id), id: GuildIdSchema }),
  z.object({ kind: z.literal(GuildSearchBy.Name), name: GuildNameSchema }),
  z.object({
    kind: z.literal(GuildSearchBy.Player),
    uuid: UuidSchema,
    displayName: z.string(),
    guildId: GuildIdSchema.optional(),
  }),
]);

export type HydratedGuildInput = z.infer<typeof HydratedGuildInputSchema>;

export const UserSearchBy = {
  DiscordId: "DISCORD_ID",
  Uuid: "UUID",
} as const;

export const UserInputSchema = z.union([
  UuidSchema.transform((id) => ({ kind: UserSearchBy.Uuid, id })),
  DiscordIdSchema.transform((id) => ({ kind: UserSearchBy.DiscordId, id })),
]);

export type UserInput = z.infer<typeof UserInputSchema>;

export const TicketSearchBy = {
  Channel: "channel",
  Owner: "owner",
} as const;

export type TicketSearchBy = (typeof TicketSearchBy)[keyof typeof TicketSearchBy];

export const TicketInputSchema = z.object({ by: z.enum(TicketSearchBy), id: DiscordIdSchema });

export type TicketInput = z.infer<typeof TicketInputSchema>;

export const VerifyCodeSchema = z.number().int().min(1000).max(9999);

export const VerifyBy = {
  Code: "CODE",
  Force: "FORCE",
} as const;

export const VerifyInputSchema = z.discriminatedUnion("method", [
  z.object({ method: z.literal(VerifyBy.Code), id: DiscordIdSchema, code: VerifyCodeSchema }),
  z.object({ method: z.literal(VerifyBy.Force), id: DiscordIdSchema, uuid: UuidSchema }),
]);

export type VerifyInput = z.infer<typeof VerifyInputSchema>;

export const CacheLevel = {
  Cache: "CACHE",
  CacheOnly: "CACHE_ONLY",
  Live: "LIVE",
} as const;

export type CacheLevel = (typeof CacheLevel)[keyof typeof CacheLevel];

export const CacheLevelSchema = z.enum(CacheLevel).default(CacheLevel.Cache);

export const LeaderboardFilterBy = {
  Page: "Page",
  Position: "Position",
  Item: "Item",
} as const;

export type LeaderboardFilterBy = (typeof LeaderboardFilterBy)[keyof typeof LeaderboardFilterBy];

export type LeaderboardFilter<ItemInput> =
  | { kind: typeof LeaderboardFilterBy.Page; page: number }
  | { kind: typeof LeaderboardFilterBy.Position; position: number }
  | { kind: typeof LeaderboardFilterBy.Item; input: ItemInput };

export function LeaderboardFilterSchema<ItemInput>(itemSearchSchema: z.ZodType<ItemInput>) {
  return z.union([
    z
      .object({ page: z.coerce.number().int().min(0) })
      .transform(({ page }) => ({ kind: LeaderboardFilterBy.Page, page })),
    z
      .object({ position: z.coerce.number().int().min(0) })
      .transform(({ position }) => ({ kind: LeaderboardFilterBy.Position, position })),
    z
      .object({ input: itemSearchSchema })
      .transform(({ input }) => ({ kind: LeaderboardFilterBy.Item, input })),
    z.strictObject({}).transform(() => ({ kind: LeaderboardFilterBy.Page, page: 0 })),
  ]) satisfies z.ZodType<LeaderboardFilter<ItemInput>>;
}

export const leaderboardField = <T>(constructor: Constructor<T>) =>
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
