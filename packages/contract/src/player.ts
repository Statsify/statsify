/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole, authMeta } from "./auth.ts";
import {
  CacheInput,
  PlayerInput,
  UuidInput,
  leaderboardField,
  leaderboardFields,
} from "./inputs.ts";
import { MAX_PLAYER_NAME_LENGTH } from "@statsify/api-client";
import { Player } from "@statsify/schemas";
import { oc, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type {
  DeletePlayerResponse,
  GetPlayerResponse,
  GetPlayerSearchResponse,
  GetStatusResponse,
  PostLeaderboardRankingsResponse,
} from "@statsify/api-client";
import type { LeaderboardResponse } from "./responses.ts";
import type { Flatten } from "@statsify/util";

export const PlayerLeaderboardInput = z.object({
  player: PlayerInput.shape.player.nullish(),
  field: leaderboardField(Player),
  page: z.coerce.number().int().min(0).default(0),
  position: z.coerce.number().int().min(1).optional(),
});

export const player = {
  get: oc
    .meta(openapi({ method: "GET", path: "/player" }))
    .input(PlayerInput.extend(CacheInput.shape))
    .output(type<GetPlayerResponse>()),

  update: oc
    .meta(openapi({ method: "POST", path: "/player", successStatus: 201 }))
    .meta(authMeta({ role: AuthRole.WORKER, weight: 0 }))
    .input(z.looseObject({ uuid: z.string(), playername: z.string(), displayname: z.string() }))
    .output(type<Flatten<Player>>()),

  group: oc
    .meta(openapi({ method: "GET", path: "/player/group" }))
    .meta(authMeta({ role: AuthRole.WORKER, weight: 10 }))
    .input(z.object({ start: z.coerce.number().min(0), end: z.coerce.number() }))
    .output(type<{ id: string; score: number; index: number }[]>()),

  delete: oc
    .meta(
      openapi({
        method: "DELETE",
        path: "/player",
        inputStructure: "detailed",
      })
    )
    .meta(authMeta({ role: AuthRole.ADMIN }))
    .input(z.object({ query: PlayerInput }))
    .output(type<DeletePlayerResponse>()),

  status: oc
    .meta(openapi({ method: "GET", path: "/player/status" }))
    .meta(authMeta({ weight: 2 }))
    .input(PlayerInput)
    .output(type<GetStatusResponse>()),

  search: oc
    .meta(openapi({ method: "GET", path: "/player/search" }))
    .meta(authMeta({ weight: 0 }))
    .input(z.object({ query: z.string().max(MAX_PLAYER_NAME_LENGTH) }))
    .output(type<GetPlayerSearchResponse>()),

  leaderboard: oc
    .meta(openapi({ method: "POST", path: "/player/leaderboards", successStatus: 201 }))
    .meta(authMeta({ weight: 3 }))
    .input(PlayerLeaderboardInput)
    .output(type<LeaderboardResponse>()),

  rankings: oc
    .meta(openapi({ method: "POST", path: "/player/leaderboards/rankings", successStatus: 201 }))
    .meta(authMeta({ weight: 5 }))
    .input(UuidInput.extend({ fields: leaderboardFields(Player) }))
    .output(type<PostLeaderboardRankingsResponse[]>()),
};
