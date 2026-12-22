/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed, AuthRole } from "../auth.ts";
import { CacheLevelSchema, PlayerInputSchema, UuidSchema } from "../inputs.ts";
import { error, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type { Player, Status } from "@statsify/schemas";
import { rankings } from "./leaderboards.ts";

export const PlayerNotFoundError = error("PlayerNotFound");
export const PlayerStatusNotFoundError = error("PlayerStatusNotFound", {
  data: z.object({
    player: z.object({
      uuid: UuidSchema,
      displayName: z.string(),
    }),
  }),
});

export type PlayerNotFoundError = typeof PlayerNotFoundError;

const PlayerSlugParams = z.object({ slug: PlayerInputSchema });

export const players = {
  get: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/players/{slug}" }))
    .input(z.object({ params: PlayerSlugParams, query: z.object({ cache: CacheLevelSchema }) }))
    .output(type<Player>())
    .errors({
      [PlayerNotFoundError.code]: PlayerNotFoundError,
    }),

  update: authed({ weight: 0, role: AuthRole.WORKER })
    .meta(openapi({ method: "POST", path: "/players", successStatus: 204 }))
    .input(
      z.object({
        body: z.looseObject({ uuid: z.string(), playername: z.string(), displayname: z.string() }),
      })
    ),

  delete: authed({ weight: 1, role: AuthRole.ADMIN })
    .meta(openapi({ method: "DELETE", path: "/players/{slug}", successStatus: 204 }))
    .input(z.object({ params: PlayerSlugParams }))
    .errors({
      [PlayerNotFoundError.code]: PlayerNotFoundError,
    }),

  status: authed({ weight: 3, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/players/{slug}/status" }))
    .input(z.object({ params: PlayerSlugParams }))
    .output(type<Status>())
    .errors({
      [PlayerNotFoundError.code]: PlayerNotFoundError,
      [PlayerStatusNotFoundError.code]: PlayerStatusNotFoundError,
    }),

  rankings: rankings(`/players/{slug}/rankings`),
};
