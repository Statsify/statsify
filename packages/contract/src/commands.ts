/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole, authMeta } from "./auth.ts";
import { oc, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type { GetCommandUsageResponse, SuccessResponse } from "@statsify/api-client";

const admin = oc.meta(authMeta({ role: AuthRole.ADMIN }));

export const commands = {
  usage: admin
    .meta(openapi({ method: "GET", path: "/commands" }))
    .output(type<GetCommandUsageResponse>()),

  run: admin
    .meta(openapi({ method: "PATCH", path: "/commands", inputStructure: "detailed" }))
    .input(z.object({ query: z.object({ command: z.string() }) }))
    .output(type<SuccessResponse>()),
};
