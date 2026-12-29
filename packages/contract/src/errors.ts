/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { error } from "@orpc/contract";
import { z } from "zod";
import { UuidSchema } from "./inputs.ts";

const PlayerPreview = z.object({
  uuid: UuidSchema,
  displayName: z.string(),
});

export const GuildNotFoundError = error("GuildNotFound");

export const PlayerNotInGuildError = error("PlayerNotInGuild", {
  data: z.object({ player: PlayerPreview }),
});

export const PlayerNotFoundError = error("PlayerNotFound");

export const PlayerStatusNotFoundError = error("PlayerStatusNotFound", {
  data: z.object({ player: PlayerPreview }),
});

export const SessionNotFoundError = error("SesionNotFound", {
  data: z.object({ player: PlayerPreview }),
});

export const UserNotFoundError = error("UserNotFound");
export const UserNotVerifiedError = error("UserNotVerified");

export const VerifyCodeNotFoundError = error("VerifyCodeNotFound");
export const BadgeNotFoundError = error("BadgeNotFound");

export const TagNotFoundError = error("TagNotFound");
export const TicketNotFoundError = error("TicketNotFound");

export const LeaderboardItemUnranked = error("LeaderboardItemUnranked");

export const HypixelUnavailableError = error("HypixelUnavailable");
export const MojangUnavailableError = error("MojangUnavailable");

export type GuildNotFoundError = InstanceType<typeof GuildNotFoundError>;
export type PlayerNotInGuildError = InstanceType<typeof PlayerNotInGuildError>;
export type PlayerNotFoundError = InstanceType<typeof PlayerNotFoundError>;
export type PlayerStatusNotFoundError = InstanceType<typeof PlayerStatusNotFoundError>;
export type SessionNotFoundError = InstanceType<typeof SessionNotFoundError>;
export type UserNotFoundError = InstanceType<typeof UserNotFoundError>;
export type UserNotVerifiedError = InstanceType<typeof UserNotVerifiedError>;
export type VerifyCodeNotFoundError = InstanceType<typeof VerifyCodeNotFoundError>;
export type BadgeNotFoundError = InstanceType<typeof BadgeNotFoundError>;
export type TagNotFoundError = InstanceType<typeof TagNotFoundError>;
export type TicketNotFoundError = InstanceType<typeof TicketNotFoundError>;
export type LeaderboardItemUnranked = InstanceType<typeof LeaderboardItemUnranked>;
export type HypixelUnavailableError = InstanceType<typeof HypixelUnavailableError>;
export type MojangUnavailableError = InstanceType<typeof MojangUnavailableError>;
