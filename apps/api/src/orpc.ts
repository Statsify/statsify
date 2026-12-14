/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole, contract, getAuthMeta } from "@statsify/contract";
import { implement, ORPCError } from "@orpc/server";
import { authorizeKey } from "./auth/auth.service.ts";
import type { IncomingMessage, ServerResponse } from "node:http";
import { config } from "@statsify/config";

export interface Context {
  request: IncomingMessage;
  response: ServerResponse;
}

export const os = implement(contract).$context<Context>();

export const authMiddleware = os.middleware(async ({ context, procedure, next }) => {
  if (await config("api.ignoreAuth", { required: false })) {
    return next();
  }

  const { weight = 1, role = AuthRole.MEMBER } = getAuthMeta(procedure) ?? {};
  const { request, response } = context;

  const apiKey =
    (request.headers["x-api-key"] as string | undefined) ??
    new URL(request.url!, "http://localhost").searchParams.get("key");

  if (!apiKey) throw new ORPCError("UNAUTHORIZED");

  const keyInfo = await authorizeKey(apiKey, weight, role);

  response.setHeader("x-ratelimit-used", keyInfo.used);
  response.setHeader("x-ratelimit-total", keyInfo.limit);
  response.setHeader("x-ratelimit-timeout", keyInfo.resetTime);

  return next();
});

export const authed = os.use(authMiddleware);

export const png = (image: Buffer) => new Blob([new Uint8Array(image)], { type: "image/png" });
