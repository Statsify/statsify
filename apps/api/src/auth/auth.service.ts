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
import { redis } from "#redis";

const RATE_LIMIT_WINDOW = 60_000;

const logger = new Logger("AuthGuard");

export async function authorizeKey(apiKey: string, weight: number, role: AuthRole) {
  const hash = hashKey(apiKey);

  const [name, ...keyInfo] = await redis.hmGet(`key:${hash}`, ["name", "role", "limit"]);

  if (name === null) throw new ORPCError("UNAUTHORIZED");

  const [apiKeyRole, apiKeyLimit] = keyInfo.map(Number);

  if (apiKeyRole < role) throw new ORPCError("FORBIDDEN");

  const time = Date.now();
  const key = `ratelimit:${hash}`;

  const [, , window] = await redis
    .multi()
    .zRemRangeByScore(key, 0, time - RATE_LIMIT_WINDOW)
    .zAdd(key, { score: time, value: `${randomUUID()}:${weight}` })
    .zRangeWithScores(key, 0, -1)
    .hIncrBy(`key:${hash}`, "requests", weight)
    .expire(key, RATE_LIMIT_WINDOW / 1000)
    .execAsPipelineTyped();

  const weightedTotal = window.reduce((acc, { value }) => acc + Number(value.split(":")[1]), 0);
  const resetTime = RATE_LIMIT_WINDOW - (time - window[0].score);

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

export async function createKey({
  name,
  apiKey = randomUUID().replaceAll("-", ""),
  role = AuthRole.MEMBER,
  limit = 30,
}: {
  name: string;
  apiKey?: string;
  role?: AuthRole;
  limit?: number;
}): Promise<string> {
  const hash = hashKey(apiKey);

  await redis.hSet(`key:${hash}`, {
    name,
    role,
    limit,
    requests: 0,
    createdAt: Date.now(),
  });

  return apiKey;
}

export async function getKey(apiKey: string): Promise<Key> {
  const hash = hashKey(apiKey);
  const key = `ratelimit:${hash}`;

  const [[name, lifetimeRequests, limit], window] = await redis
    .multi()
    .hmGet(`key:${hash}`, ["name", "requests", "limit"])
    .zRangeWithScores(key, 0, -1)
    .execAsPipelineTyped();

  const recentRequests = window.reduce((acc, { value }) => acc + Number(value.split(":")[1]), 0);

  const time = Date.now();

  const resetTime = RATE_LIMIT_WINDOW - (time - Number(window[0]?.score));

  return {
    name: name!,
    lifetimeRequests: Number(lifetimeRequests),
    recentRequests,
    resetTime,
    limit: Number(limit),
  };
}

function hashKey(apiKey: string): string {
  return createHash("sha256").update(apiKey).digest("hex");
}
