/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PlayerInput } from "./inputs.ts";
import { UserIdInput } from "./user.ts";
import { authMeta } from "./auth.ts";
import { oc, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type { GetPlayerResponse, GetSessionResponse, SuccessResponse } from "@statsify/api-client";

export const session = {
  get: oc
    .meta(openapi({ method: "GET", path: "/session" }))
    .meta(authMeta({ weight: 2 }))
    .input(PlayerInput.extend({ userUuid: z.string().optional() }))
    .output(type<GetSessionResponse>()),

  reset: oc
    .meta(openapi({ method: "PATCH", path: "/session", inputStructure: "detailed" }))
    .input(z.object({ query: PlayerInput }))
    .output(type<GetPlayerResponse>()),

  delete: oc
    .meta(openapi({ method: "DELETE", path: "/session", inputStructure: "detailed" }))
    .input(z.object({ query: UserIdInput }))
    .output(type<SuccessResponse>()),
};
