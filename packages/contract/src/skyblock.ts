/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole, authMeta } from "./auth.ts";
import { CacheInput, PlayerInput, leaderboardField } from "./inputs.ts";
import { SKYBLOCK_SECTIONS } from "@statsify/skyblock";
import { SkyBlockStats } from "@statsify/schemas";
import { oc, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type {
  GetSkyBlockBingoResponse,
  GetSkyBlockItemsResponse,
  GetSkyBlockMayorResponse,
  GetSkyBlockPriceResponse,
  GetSkyBlockProfileResponse,
  GetSkyBlockProfilesResponse,
  PostSkyBlockRankingsResponse,
} from "@statsify/api-client";
import type { LeaderboardResponse } from "./responses.ts";

export const skyblock = {
  profiles: oc
    .meta(openapi({ method: "GET", path: "/skyblock/profiles" }))
    .meta(authMeta({ role: AuthRole.WORKER, weight: 2 }))
    .input(PlayerInput.extend(CacheInput.shape))
    .output(type<GetSkyBlockProfilesResponse>()),

  profile: oc
    .meta(openapi({ method: "GET", path: "/skyblock/profile" }))
    .meta(authMeta({ role: AuthRole.WORKER, weight: 3 }))
    .input(
      PlayerInput.extend(CacheInput.shape).extend({
        profile: z.string().max(36).optional().meta({
          example: "Strawberry",
          description: "A profile id or cute name; the player's selected profile by default",
        }),
        sections: z
          .string()
          .transform((value) => value.split(",").filter(Boolean))
          .pipe(z.array(z.enum(SKYBLOCK_SECTIONS)))
          .meta({
            example: "skills,networth",
            description: `Comma-separated sections of the member to compute: ${SKYBLOCK_SECTIONS.join(", ")}`,
          }),
      })
    )
    .output(type<GetSkyBlockProfileResponse>()),

  price: oc
    .meta(openapi({ method: "GET", path: "/skyblock/price" }))
    .meta(authMeta({ role: AuthRole.WORKER, weight: 1 }))
    .input(
      z.object({
        item: z.string().max(100).meta({
          example: "HYPERION",
          description: "A price key from /skyblock/items",
        }),
      })
    )
    .output(type<GetSkyBlockPriceResponse>()),

  mayor: oc
    .meta(openapi({ method: "GET", path: "/skyblock/mayor" }))
    .meta(authMeta({ role: AuthRole.WORKER, weight: 1 }))
    .output(type<GetSkyBlockMayorResponse>()),

  bingo: oc
    .meta(openapi({ method: "GET", path: "/skyblock/bingo" }))
    .meta(authMeta({ role: AuthRole.WORKER, weight: 2 }))
    .input(PlayerInput)
    .output(type<GetSkyBlockBingoResponse>()),

  head: oc
    .meta(openapi({ method: "GET", path: "/skyblock/head" }))
    .meta(authMeta({ role: AuthRole.WORKER, weight: 0 }))
    .input(
      z.object({
        // Texture URLs drop a hash's leading zeros.
        hash: z.string().regex(/^[\da-f]{1,64}$/),
      })
    )
    .output(type<Blob>()),

  items: oc
    .meta(openapi({ method: "GET", path: "/skyblock/items" }))
    .meta(authMeta({ role: AuthRole.WORKER, weight: 0 }))
    .input(z.object({ query: z.string().max(100).meta({ example: "hyperion" }) }))
    .output(type<GetSkyBlockItemsResponse>()),

  leaderboard: oc
    .meta(openapi({ method: "POST", path: "/skyblock/leaderboards", successStatus: 201 }))
    .meta(authMeta({ role: AuthRole.WORKER, weight: 3 }))
    .input(
      z.object({
        player: PlayerInput.shape.player.nullish(),
        field: leaderboardField(SkyBlockStats),
        page: z.coerce.number().int().min(0).default(0),
        position: z.coerce.number().int().min(1).optional(),
      })
    )
    .output(type<LeaderboardResponse>()),

  rankings: oc
    .meta(openapi({ method: "POST", path: "/skyblock/leaderboards/rankings", successStatus: 201 }))
    .meta(authMeta({ role: AuthRole.WORKER, weight: 5 }))
    .input(PlayerInput)
    .output(type<PostSkyBlockRankingsResponse[]>()),
};
