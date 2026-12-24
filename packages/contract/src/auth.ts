/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { defineMeta, error, oc } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";

export const AuthRole = {
  MEMBER: 0,
  WORKER: 300,
  ADMIN: 999,
} as const;

export type AuthRole = (typeof AuthRole)[keyof typeof AuthRole];

export interface AuthMeta {
  weight: number;
  role: AuthRole;
}

const [authMeta, getAuthMeta] = defineMeta(
  "auth",
  (incoming: AuthMeta, current: AuthMeta | undefined) => ({ ...current, ...incoming })
);

export const UnauthorizedError = error("UNAUTHORIZED");
export const TooManyRequestsError = error("TOO_MANY_REQUESTS");

export const authed = (meta: AuthMeta) =>
  oc
    .meta(openapi({ inputStructure: "detailed" }))
    .meta(authMeta(meta))
    .input(z.object({ headers: z.object({ "x-api-key": z.string().optional() }).optional() }))
    .errors({
      [UnauthorizedError.code]: UnauthorizedError,
      [TooManyRequestsError.code]: TooManyRequestsError,
    });

export { getAuthMeta };
