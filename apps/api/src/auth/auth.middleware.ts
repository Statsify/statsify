/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { getAuthMeta } from "@statsify/contract";
import { ORPCError } from "@orpc/server";
import { config } from "@statsify/config";
import { os } from "../orpc.ts";

export const authMiddleware = os.middleware(async ({ context, procedure, next }) => {
  if (await config("api.ignoreAuth", { required: false })) {
    return next();
  }

  const meta = getAuthMeta(procedure);
  if (meta?.weight === undefined || meta?.role === undefined) {
    return next();
  }

  const { request, response, authService } = context;

  const apiKey =
    (request.headers["x-api-key"] as string | undefined) ??
    new URL(request.url!, "http://localhost").searchParams.get("key");

  if (!apiKey) throw new ORPCError("UNAUTHORIZED");

  const keyInfo = await authService.limited(apiKey, meta.weight, meta.role);

  response.setHeader("x-ratelimit-used", keyInfo.used);
  response.setHeader("x-ratelimit-total", keyInfo.limit);
  response.setHeader("x-ratelimit-timeout", keyInfo.resetTime);

  return next();
});
