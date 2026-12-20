/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { CacheLevelSchema, GuildInputSchema } from "../inputs.ts";
import { Guild } from "@statsify/schemas";
import { error, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import { authed, AuthRole } from "../auth.ts";
import { rankings } from "./leaderboards.ts";
import { PlayerNotFoundError } from "./players.ts";

export const GuildNotFoundError = error("GUILD_NOT_FOUND");
export const PlayerNotInGuildError = error("PLAYER_NOT_IN_GUILD");

const GetGuildInput = z.object({
  params: GuildInputSchema,
  query: z.object({ cache: CacheLevelSchema }),
});

export const guilds = {
  get: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/guild/{by}/{slug}" }))
    .input(GetGuildInput)
    .output(type<Guild>())
    .errors({
      [GuildNotFoundError.code]: GuildNotFoundError,
      [PlayerNotInGuildError.code]: PlayerNotInGuildError,
      [PlayerNotFoundError.code]: PlayerNotFoundError,
    }),

  getWithMaster: authed({ weight: 2, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/guild/{by}/{slug}/master" }))
    .input(GetGuildInput)
    .output(type<Guild>()),

  getWithMembers: authed({ weight: 120, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/guild/{by}/{slug}/members" }))
    .input(GetGuildInput)
    .output(type<Guild>()),

  rankings: rankings("/guilds/{by}/{slug}"),
};
