/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole, authed } from "../auth.ts";
import { DiscordIdSchema, UserInputSchema, VerifyInputSchema } from "../inputs.ts";
import { type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import { type User, UserTier } from "@statsify/schemas";
import { BadgeNotFoundError, UserNotFoundError, VerifyCodeNotFoundError } from "../errors.ts";

const admin = authed({ role: AuthRole.ADMIN, weight: 1 });

const UserParams = z.object({ slug: UserInputSchema });

const PremiumUpdateSchema = z.object({
  tier: z.enum(UserTier).nullable().optional(),
  patreon: z.boolean().optional(),
  serverBooster: z.boolean().optional(),
});

export type PremiumUpdate = z.infer<typeof PremiumUpdateSchema>;

export type PremiumUser = Pick<User, "id" | "tier" | "patreon" | "serverBooster">;

export const users = {
  get: admin
    .meta(openapi({ method: "GET", path: "/users/{slug}" }))
    .input(z.object({ params: UserParams }))
    .output(type<User>())
    .errors({
      [UserNotFoundError.code]: UserNotFoundError,
    }),

  update: admin
    .meta(openapi({ method: "PATCH", path: "/users/{slug}" }))
    .input(
      z.object({
        params: UserParams,
        body: z
          .looseObject({
            serverMember: z.boolean().nullish(),
            theme: z
              .object({
                font: z.string().nullish(),
                palette: z.string().nullish(),
                boxes: z.string().nullish(),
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
    .output(type<User>())
    .errors({
      [UserNotFoundError.code]: UserNotFoundError,
    }),

  premium: admin
    .meta(openapi({ method: "GET", path: "/users/premium" }))
    .output(type<PremiumUser[]>()),

  updatePremium: admin
    .meta(openapi({ method: "PATCH", path: "/users/{id}/premium" }))
    .input(z.object({ params: z.object({ id: DiscordIdSchema }), body: PremiumUpdateSchema }))
    .output(type<User>()),

  badge: admin
    .meta(openapi({ method: "GET", path: "/users/{slug}/badge" }))
    .input(z.object({ params: UserParams }))
    .output(type<Blob>())
    .errors({
      [UserNotFoundError.code]: UserNotFoundError,
      [BadgeNotFoundError.code]: BadgeNotFoundError,
    }),

  updateBadge: admin
    .meta(openapi({ method: "PUT", path: "/users/{slug}/badge", successStatus: 204 }))
    .input(z.object({ params: UserParams, body: z.instanceof(Blob) })),

  deleteBadge: admin
    .meta(openapi({ method: "DELETE", path: "/users/{slug}/badge", successStatus: 204 }))
    .input(z.object({ params: UserParams })),

  verify: admin
    .meta(openapi({ method: "PUT", path: "/users" }))
    .input(z.object({ body: VerifyInputSchema }))
    .output(type<User>())
    .errors({
      [VerifyCodeNotFoundError.code]: VerifyCodeNotFoundError,
    }),

  unverify: admin
    .meta(openapi({ method: "DELETE", path: "/users/{slug}", inputStructure: "detailed" }))
    .input(z.object({ params: UserParams }))
    .output(type<User>()),
};
