/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { DiscordIdSchema, PlayerInputSchema, UuidSchema } from "../inputs.ts";
import { authed, AuthRole } from "../auth.ts";
import { error, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type { Player } from "@statsify/schemas";
import { PlayerNotFoundError } from "./players.ts";

export const SessionNotFoundError = error("SesionNotFound", {
  data: z.object({
    player: z.object({
      uuid: UuidSchema,
      displayName: z.string(),
    }),
  }),
});

export type SessionNotFoundError = typeof SessionNotFoundError;

export const sessions = {
  get: authed({ weight: 2, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/sessions/{slug}" }))
    .input(
      z.object({
        params: z.object({ slug: PlayerInputSchema }),
        query: z.object({ userUuid: UuidSchema.optional() }),
      })
    )
    .output(type<Player>())
    .errors({
      [PlayerNotFoundError.code]: PlayerNotFoundError,
      [SessionNotFoundError.code]: SessionNotFoundError,
    }),

  reset: authed({ weight: 2, role: AuthRole.ADMIN })
    .meta(openapi({ method: "PATCH", path: "/sessions/{slug}" }))
    .input(z.object({ params: z.object({ slug: PlayerInputSchema }) }))
    .output(type<Player>()),

  delete: authed({ weight: 1, role: AuthRole.ADMIN })
    .meta(openapi({ method: "DELETE", path: "/sessions/{id}", successStatus: 204 }))
    .input(z.object({ params: z.object({ id: DiscordIdSchema }) })),
};
