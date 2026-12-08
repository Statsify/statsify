/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { CacheInput, leaderboardField, leaderboardFields } from "./inputs.ts";
import { PlayerLeaderboardInput } from "./player.ts";
import { Guild } from "@statsify/schemas";
import type { LeaderboardResponse } from "./responses.ts";
import { GuildQuery, MAX_GUILD_NAME_LENGTH } from "@statsify/api-client";
import { authMeta } from "./auth.ts";
import { oc, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type { PostLeaderboardRankingsResponse } from "@statsify/api-client";

export const guild = {
  get: oc
    .meta(openapi({ method: "GET", path: "/guild" }))
    .meta(authMeta({ weight: 120 }))
    .input(
      CacheInput.extend({
        guild: z.string().min(1).max(36).meta({
          example: "bluebloods",
          description: "The guild's name or id or a guild member's uuid",
        }),
        // Separate meta calls keep the description off the shared GuildQuery schema
        type: z.enum(GuildQuery).meta({ id: "GuildQuery" }).meta({
          example: GuildQuery.ID,
          description:
            "The way you want to query the guild, either search by the name, the uuid of a guild member or the guild id",
        }),
      })
    )
    .output(type<{ success: boolean; guild: Guild | null }>()),

  leaderboard: oc
    .meta(openapi({ method: "POST", path: "/guild/leaderboards", successStatus: 201 }))
    .meta(authMeta({ weight: 10 }))
    .input(
      z.object({
        field: leaderboardField(Guild),
        page: z.coerce.number().int().min(0).default(0),
        position: z.coerce.number().int().min(1).optional(),
        guild: z.string().min(3).max(MAX_GUILD_NAME_LENGTH).nullish(),
      })
    )
    .output(type<LeaderboardResponse>()),

  memberLeaderboard: oc
    .meta(openapi({ method: "POST", path: "/guild/leaderboards/members", successStatus: 201 }))
    .meta(authMeta({ weight: 3 }))
    .input(PlayerLeaderboardInput.extend({ guild: z.string().min(3).max(MAX_GUILD_NAME_LENGTH) }))
    .output(type<LeaderboardResponse>()),

  rankings: oc
    .meta(openapi({ method: "POST", path: "/guild/leaderboards/rankings", successStatus: 201 }))
    .meta(authMeta({ weight: 3 }))
    .input(z.object({ fields: leaderboardFields(Guild), id: z.string().length(24) }))
    .output(type<PostLeaderboardRankingsResponse[]>()),
};
