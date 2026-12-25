/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { oc, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";

export const linkedRoles = {
  authorize: oc
    .meta(openapi({ method: "GET", path: "/linked-roles", outputStructure: "detailed" }))
    .output(type<{ status: 302; headers: { location: string; "set-cookie": string } }>()),

  callback: oc
    .meta(
      openapi({
        method: "GET",
        path: "/linked-roles/callback",
        inputStructure: "detailed",
        outputStructure: "detailed",
      })
    )
    .input(
      z.object({
        query: z.object({ code: z.string().optional(), state: z.string().optional() }),
        headers: z.object({ cookie: z.string().optional() }),
      })
    )
    .output(type<{ headers: { "set-cookie": string }; body: Blob }>()),
};
