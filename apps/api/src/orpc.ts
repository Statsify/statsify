/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole, contract, getAuthMeta } from "@statsify/contract";
import { implement, ORPCError } from "@orpc/server";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { RedisClient } from "./redis.ts";
import { config } from "@statsify/config";
import type { ReturnModelType } from "@typegoose/typegoose";
import type {
  Commands,
  Guild,
  Player,
  Session,
  Skin,
  Tag,
  Ticket,
  User,
  VerifyCode,
} from "@statsify/schemas";
import { limitKey } from "./auth/service.ts";
import type { Connection as MongoConnection } from "mongoose";

export interface AppContext {
  mongo: MongoConnection;
  redis: RedisClient;
  commands: ReturnModelType<typeof Commands>;
  guilds: ReturnModelType<typeof Guild>;
  players: ReturnModelType<typeof Player>;
  sessions: ReturnModelType<typeof Session>;
  skins: ReturnModelType<typeof Skin>;
  tags: ReturnModelType<typeof Tag>;
  tickets: ReturnModelType<typeof Ticket>;
  users: ReturnModelType<typeof User>;
  verifyCodes: ReturnModelType<typeof VerifyCode>;
}

export interface RequestContext extends AppContext {
  request: IncomingMessage;
  response: ServerResponse;
}

export const os = implement(contract).$context<RequestContext>();

const authMiddleware = os.middleware(async ({ context, procedure, next }) => {
  if (await config("api.ignoreAuth", { required: false })) {
    return next();
  }

  const { weight = 1, role = AuthRole.MEMBER } = getAuthMeta(procedure) ?? {};
  const { request, response } = context;

  const apiKey =
    (request.headers["x-api-key"] as string | undefined) ??
    new URL(request.url!, "http://localhost").searchParams.get("key");

  if (!apiKey) throw new ORPCError("UNAUTHORIZED");

  const keyInfo = await limitKey(context, apiKey, weight, role);

  response.setHeader("x-ratelimit-used", keyInfo.used);
  response.setHeader("x-ratelimit-total", keyInfo.limit);
  response.setHeader("x-ratelimit-timeout", keyInfo.resetTime);

  return next();
});

export const authed = os.use(authMiddleware);

export const png = (image: Buffer) => new Blob([new Uint8Array(image)], { type: "image/png" });
