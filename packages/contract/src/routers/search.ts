/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type } from "@orpc/contract";
import { authed, AuthRole } from "../auth.ts";
import { HypixelUsernameSchema } from "../inputs.ts";
import { openapi } from "@orpc/openapi";
import { z } from "zod";

export const search = {
  players: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/search/players" }))
    .input(z.object({ query: z.object({ q: HypixelUsernameSchema }) }))
    .output(type<string[]>()),
};
