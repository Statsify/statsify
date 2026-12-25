/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { DiscordIdSchema, PlayerInputSchema, UuidSchema } from "../inputs.ts";
import { authed, AuthRole } from "../auth.ts";
import { type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type { Player } from "@statsify/schemas";
import {
  HypixelUnavailableError,
  PlayerNotFoundError,
  SessionNotFoundError,
  UserNotFoundError,
  UserNotVerifiedError,
} from "../errors.ts";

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
      [HypixelUnavailableError.code]: HypixelUnavailableError,
    }),

  reset: authed({ weight: 2, role: AuthRole.ADMIN })
    .meta(openapi({ method: "PATCH", path: "/sessions/{slug}" }))
    .input(z.object({ params: z.object({ slug: PlayerInputSchema }) }))
    .output(type<Player>())
    .errors({
      [PlayerNotFoundError.code]: PlayerNotFoundError,
      [SessionNotFoundError.code]: SessionNotFoundError,
      [HypixelUnavailableError.code]: HypixelUnavailableError,
    }),

  delete: authed({ weight: 1, role: AuthRole.ADMIN })
    .meta(openapi({ method: "DELETE", path: "/sessions/{id}", successStatus: 204 }))
    .input(z.object({ params: z.object({ id: DiscordIdSchema }) }))
    .errors({
      [UserNotFoundError.code]: UserNotFoundError,
      [UserNotVerifiedError.code]: UserNotVerifiedError,
    }),
};
