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
import { users } from "./routers/users.ts";

export const contract = {
  commands,
  guilds,
  home,
  hypixelResources,
  leaderboards: {
    players: leaderboards(Player, "/players"),
    guilds: leaderboards(Guild, "/guilds"),
  },
  players,
  search,
  sessions,
  skins,
  users,
};

export { AuthRole, type AuthMeta, getAuthMeta } from "./auth.ts";
export {
  UserSearchBy,
  GuildSearchBy,
  PlayerSearchBy,
  VerifyBy,
  HypixelUsernameSchema,
  CacheLevel,
  type UserInput,
  type PlayerInput,
  type GuildInput,
  type VerifyInput,
} from "./inputs.ts";
export { SessionNotFoundError } from "./routers/sessions.ts";
export { PlayerNotFoundError, PlayerStatusNotFoundError } from "./routers/players.ts";
export { UserNotFoundError, VerifyCodeNotFoundError, BadgeNotFoundError } from "./routers/users.ts";
