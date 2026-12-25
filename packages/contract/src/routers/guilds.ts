/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { CacheLevel, CacheLevelSchema, GuildInputSchema } from "../inputs.ts";
import { Guild } from "@statsify/schemas";
import { type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import { authed, AuthRole } from "../auth.ts";
import {
  GuildNotFoundError,
  HypixelUnavailableError,
  PlayerNotFoundError,
  PlayerNotInGuildError,
} from "../errors.ts";
import { rankings } from "./leaderboards.ts";

export const guilds = {
  get: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/guilds/{by}/{slug}" }))
    .input(
      z.object({
        params: GuildInputSchema,
        query: z.object({ cache: CacheLevelSchema }).default({ cache: CacheLevel.Cache }),
      })
    )
    .output(type<Guild>())
    .errors({
      [GuildNotFoundError.code]: GuildNotFoundError,
      [PlayerNotInGuildError.code]: PlayerNotInGuildError,
      [PlayerNotFoundError.code]: PlayerNotFoundError,
      [HypixelUnavailableError.code]: HypixelUnavailableError,
    }),

  rankings: rankings(Guild, "/guilds/{by}/{slug}/rankings", GuildInputSchema, {
    [GuildNotFoundError.code]: GuildNotFoundError,
    [PlayerNotInGuildError.code]: PlayerNotInGuildError,
    [PlayerNotFoundError.code]: PlayerNotFoundError,
    [HypixelUnavailableError.code]: HypixelUnavailableError,
  }),
};
