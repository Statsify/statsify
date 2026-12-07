/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { defineMeta, oc, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type { GetKeyResponse } from "@statsify/api-client";

export const AuthRole = {
  MEMBER: 0,
  SITE: 100,
  WORKER: 300,
  ADMIN: 999,
} as const;

export type AuthRole = (typeof AuthRole)[keyof typeof AuthRole];

export interface AuthMeta {
  weight?: number;
  role?: AuthRole;
  siteUnlimited?: boolean;
}

export const [authMeta, getAuthMeta] = defineMeta(
  "auth",
  (incoming: AuthMeta, current: AuthMeta | undefined) => ({ ...current, ...incoming })
);

export const SITE_ONLY = authMeta({ role: AuthRole.SITE, siteUnlimited: true });

export const auth = {
  createKey: oc
    .meta(openapi({ method: "POST", path: "/auth/key", successStatus: 201 }))
    .meta(authMeta({ role: AuthRole.ADMIN }))
    .input(z.object({ name: z.string() }))
    .output(type<string>()),

  getKey: oc
    .meta(openapi({ method: "GET", path: "/auth/key", inputStructure: "detailed" }))
    .input(
      z.object({
        query: z.object({ key: z.string().optional() }),
        headers: z.object({ "x-api-key": z.string().optional() }),
      })
    )
    .output(type<GetKeyResponse>()),
};
