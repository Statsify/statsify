/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole, authed } from "../auth.ts";
import { DiscordIdSchema } from "../inputs.ts";
import { TagNotFoundError } from "../errors.ts";
import { openapi } from "@orpc/openapi";
import { type } from "@orpc/contract";
import { z } from "zod";
import type { Tag } from "@statsify/schemas";

const admin = authed({ weight: 1, role: AuthRole.ADMIN });

const TagParams = z.object({ name: z.string().toLowerCase() });

export const tags = {
  list: admin.meta(openapi({ method: "GET", path: "/tags" })).output(type<Tag[]>()),

  get: admin
    .meta(openapi({ method: "GET", path: "/tags/{name}" }))
    .input(z.object({ params: TagParams }))
    .output(type<Tag>())
    .errors({ [TagNotFoundError.code]: TagNotFoundError }),

  save: admin.meta(openapi({ method: "PUT", path: "/tags/{name}", successStatus: 204 })).input(
    z.object({
      params: TagParams,
      body: z.object({
        id: DiscordIdSchema,
        content: z.string(),
        attachment: z.string().optional(),
      }),
    })
  ),

  delete: admin
    .meta(openapi({ method: "DELETE", path: "/tags/{name}" }))
    .input(z.object({ params: TagParams }))
    .output(type<Tag>())
    .errors({ [TagNotFoundError.code]: TagNotFoundError }),
};
