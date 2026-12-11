/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PlayerInput } from "../inputs.ts";
import { UserIdInput } from "./user.ts";
import { authed, AuthRole } from "../auth.ts";
import { type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type { GetPlayerResponse } from "@statsify/api-client";
import type { Player } from "@statsify/schemas";

export const sessions = {
  get: authed({ weight: 2, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/sessions/{slug}" }))
    .input(PlayerInput.extend({ userUuid: z.string().optional() }))
    .output(type<{ success: boolean; player: Player | null }>()),

  reset: authed({ weight: 2, role: AuthRole.ADMIN })
    .meta(openapi({ method: "PATCH", path: "/sessions/{slug}" }))
    .input(z.object({ query: PlayerInput }))
    .output(type<GetPlayerResponse>()),

  delete: authed({ weight: 1, role: AuthRole.ADMIN })
    .meta(openapi({ method: "DELETE", path: "/sessions/{id}", successStatus: 204 }))
    .input(z.object({ query: UserIdInput })),
};
