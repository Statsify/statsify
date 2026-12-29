/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Guild, Player } from "@statsify/schemas";
import { commands } from "./routers/commands.ts";
import { guilds } from "./routers/guilds.ts";
import { home } from "./routers/home.ts";
import { hypixelResources } from "./routers/hypixel-resources.ts";
import { leaderboards } from "./routers/leaderboards.ts";
import { players } from "./routers/players.ts";
import { search } from "./routers/search.ts";
import { sessions } from "./routers/sessions.ts";
import { skins } from "./routers/skins.ts";
import { tags } from "./routers/tags.ts";
import { tickets } from "./routers/tickets.ts";
import { users } from "./routers/users.ts";
import { GuildInputSchema, LeaderboardFilterSchema, PlayerInputSchema } from "./inputs.ts";
import {
  GuildNotFoundError,
  HypixelUnavailableError,
  PlayerNotFoundError,
  PlayerNotInGuildError,
} from "./errors.ts";

export const contract = {
  commands,
  guilds,
  home,
  hypixelResources,
  leaderboards: {
    players: leaderboards(Player, "/players", LeaderboardFilterSchema(PlayerInputSchema), {
      [PlayerNotFoundError.code]: PlayerNotFoundError,
      [HypixelUnavailableError.code]: HypixelUnavailableError,
    }),
    guilds: leaderboards(Guild, "/guilds", LeaderboardFilterSchema(GuildInputSchema), {
      [GuildNotFoundError.code]: GuildNotFoundError,
      [PlayerNotInGuildError.code]: PlayerNotInGuildError,
      [PlayerNotFoundError.code]: PlayerNotFoundError,
      [HypixelUnavailableError.code]: HypixelUnavailableError,
    }),
  },
  players,
  search,
  sessions,
  skins,
  tags,
  tickets,
  users,
};

export { AuthRole, type AuthMeta, getAuthMeta } from "./auth.ts";
export {
  UserSearchBy,
  GuildSearchBy,
  PlayerSearchBy,
  TicketSearchBy,
  VerifyBy,
  LeaderboardFilterBy,
  HypixelUsernameSchema,
  CacheLevel,
  type UserInput,
  type PlayerInput,
  type GuildInput,
  type HydratedGuildInput,
  type TicketInput,
  type VerifyInput,
  type LeaderboardFilter,
} from "./inputs.ts";
export * from "./errors.ts";
export type { Leaderboard, LeaderboardItem, Ranking } from "./routers/leaderboards.ts";
export { type HealthCheck, HealthStatus } from "./routers/home.ts";
export type { PremiumUpdate, PremiumUser } from "./routers/users.ts";
