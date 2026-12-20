/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole, authed } from "../auth.ts";
import { type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";

export const commands = {
  usage: authed({ weight: 1, role: AuthRole.ADMIN })
    .meta(openapi({ method: "GET", path: "/commands" }))
    .output(type<Record<string, number>>()),

  run: authed({ weight: 1, role: AuthRole.ADMIN })
    .meta(openapi({ method: "PATCH", path: "/commands/{command}", successStatus: 204 }))
    .input(z.object({ params: z.object({ command: z.string() }) })),
};
