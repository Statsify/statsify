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
import { PlayerNotFoundError } from "./players.ts";

export const GuildNotFoundError = error("GuildNotFound");
export const PlayerNotInGuildError = error("PlayerNotInGuild");

export const guilds = {
  get: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/guild/{by}/{slug}" }))
    .input(
      z.object({
        params: GuildInputSchema,
        query: z.object({ cache: CacheLevelSchema }),
      })
    )
    .output(type<Guild>())
    .errors({
      [GuildNotFoundError.code]: GuildNotFoundError,
      [PlayerNotInGuildError.code]: PlayerNotInGuildError,
      [PlayerNotFoundError.code]: PlayerNotFoundError,
    }),
};
