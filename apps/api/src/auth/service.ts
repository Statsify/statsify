/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole } from "@statsify/contract";
import { Key } from "@statsify/schemas";
import { Logger } from "@statsify/logger";
import { ORPCError } from "@orpc/server";
import { createHash, randomUUID } from "node:crypto";
import type { AppContext } from "../orpc.ts";

const logger = new Logger("AuthGuard");
const hash = (apiKey: string): string => createHash("sha256").update(apiKey).digest("hex");

// auth functions only need redis from the context
// makes it easier to call them within the api-key script
type RedisContext = Pick<AppContext, "redis">;

export async function limitKey(ctx: RedisContext, apiKey: string, weight: number, role: AuthRole) {
  const hashedKey = hash(apiKey);

  const [name, ...keyInfo] = await ctx.redis.hmGet(`key:${hashedKey}`, ["name", "role", "limit"]);

  if (name === null) throw new ORPCError("UNAUTHORIZED");

  const [apiKeyRole, apiKeyLimit] = keyInfo.map(Number);

  if (apiKeyRole < role) throw new ORPCError("FORBIDDEN");

  const time = Date.now();
  const expirey = 60_000;
  const key = `ratelimit:${hashedKey}`;

  const [, , window] = await ctx.redis
    .multi()
    .zRemRangeByScore(key, 0, time - expirey)
    .zAdd(key, { score: time, value: `${randomUUID()}:${weight}` })
    .zRangeWithScores(key, 0, -1)
    .hIncrBy(`key:${hashedKey}`, "requests", weight)
    .expire(key, expirey / 1000)
    .execAsPipelineTyped();

  const weightedTotal = window.reduce((acc, { value }) => acc + Number(value.split(":")[1]), 0);
  const resetTime = 60_000 - (time - window[0].score);

  if (weightedTotal > apiKeyLimit) {
    logger.warn(
      `${name} has exceeded their request limit of ${apiKeyLimit} and has requested ${weightedTotal} times`
    );

    throw new ORPCError("TOO_MANY_REQUESTS");
  }

  return {
    used: weightedTotal,
    limit: apiKeyLimit,
    resetTime,
  };
}

export async function createKey(
  ctx: RedisContext,
  {
    name,
    apiKey = randomUUID().replaceAll("-", ""),
    role = AuthRole.MEMBER,
    limit = 30,
  }: {
    name: string;
    apiKey?: string;
    role?: AuthRole;
    limit?: number;
  }
): Promise<string> {
  const hashedKey = hash(apiKey);

  await ctx.redis.hSet(`key:${hashedKey}`, {
    name,
    role,
    limit,
    requests: 0,
    createdAt: Date.now(),
  });

  return apiKey;
}

export async function getKey(ctx: RedisContext, apiKey: string): Promise<Key> {
  const hashedKey = hash(apiKey);
  const key = `ratelimit:${hashedKey}`;

  const [[name, lifetimeRequests, limit], window] = await ctx.redis
    .multi()
    .hmGet(`key:${hashedKey}`, ["name", "requests", "limit"])
    .zRangeWithScores(key, 0, -1)
    .execAsPipelineTyped();

  const recentRequests = window.reduce((acc, { value }) => acc + Number(value.split(":")[1]), 0);

  const time = Date.now();

  const resetTime = 60_000 - (time - Number(window[0]?.score));

  return {
    name: name!,
    lifetimeRequests: Number(lifetimeRequests),
    recentRequests,
    resetTime,
    limit: Number(limit),
  };
}
