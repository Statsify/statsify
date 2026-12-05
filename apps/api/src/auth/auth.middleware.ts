/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole, getAuthMeta } from "@statsify/contract";
import { ORPCError } from "@orpc/server";
import { config } from "@statsify/util";
import { os } from "../orpc.js";

export const authMiddleware = os.middleware(async ({ context, procedure, next }) => {
  if (await config("api.ignoreAuth", { required: false })) {
    return next();
  }

  const { weight = 1, role = AuthRole.MEMBER } = getAuthMeta(procedure) ?? {};
  const { request, reply, authService } = context;

  const apiKey: string =
    (request.headers["x-api-key"] as string) ?? (request.query as Record<string, string>)["key"];

  if (!apiKey) throw new ORPCError("UNAUTHORIZED");

  const keyInfo = await authService.limited(apiKey, weight, role);

  reply.headers({
    "x-ratelimit-used": keyInfo.used,
    "x-ratelimit-total": keyInfo.limit,
    "x-ratelimit-timeout": keyInfo.resetTime,
  });

  return next();
});
