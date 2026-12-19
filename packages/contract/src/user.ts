/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole, authMeta } from "./auth.ts";
import { UuidInput } from "./inputs.ts";
import { oc, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type { PutUserBadgeResponse } from "@statsify/api-client";
import type { User } from "@statsify/schemas";

export const UserIdInput = z.object({ id: z.string().min(17).max(20).describe("Discord ID") });

const UserInput = z.object({ tag: z.string().min(17).max(36).describe("Discord ID or UUID") });

const admin = oc.meta(authMeta({ role: AuthRole.ADMIN }));

const userResponse = type<{ success: boolean; user: User | null }>();

export const user = {
  get: admin
    .meta(openapi({ method: "GET", path: "/user" }))
    .input(UserInput)
    .output(userResponse),

  update: admin
    .meta(openapi({ method: "PATCH", path: "/user", inputStructure: "detailed" }))
    .input(
      z.object({
        query: UserInput,
        body: z
          .looseObject({
            serverMember: z.boolean().nullish(),
            theme: z
              .object({
                font: z.string().nullish(),
                palette: z.string().nullish(),
                boxes: z.string().nullish(),
                boxColor: z.number().nullish(),
              })
              .optional(),
            footer: z
              .object({
                message: z.string().nullish(),
                icon: z.number().nullish(),
              })
              .optional(),
            locale: z.string().nullish(),
          })
          .default({}),
      })
    )
    .output(userResponse),

  badge: admin
    .meta(openapi({ method: "GET", path: "/user/badge" }))
    .input(UserInput)
    .output(type<Blob>()),

  setBadge: admin
    .meta(openapi({ method: "PUT", path: "/user/badge", inputStructure: "detailed" }))
    .input(z.object({ query: UserInput, body: z.instanceof(Blob) }))
    .output(type<PutUserBadgeResponse>()),

  deleteBadge: admin
    .meta(openapi({ method: "DELETE", path: "/user/badge", inputStructure: "detailed" }))
    .input(z.object({ query: UserInput }))
    .output(type<PutUserBadgeResponse>()),

  verify: admin
    .meta(openapi({ method: "PUT", path: "/user", inputStructure: "detailed" }))
    .input(
      z.object({
        query: z.object({
          uuid: UuidInput.shape.uuid.optional(),
          id: z.string().min(17).describe("Discord ID"),
          code: z.string().length(4).optional().describe("Verification Code"),
        }),
      })
    )
    .output(userResponse),

  unverify: admin
    .meta(openapi({ method: "DELETE", path: "/user", inputStructure: "detailed" }))
    .input(z.object({ query: UserInput }))
    .output(userResponse),
};
