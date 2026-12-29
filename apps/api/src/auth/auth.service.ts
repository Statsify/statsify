/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { AuthRole } from "@statsify/contract";
import { Key } from "@statsify/schemas";
import { ORPCError } from "@orpc/server";
import type { RedisClient } from "#redis";
import { createHash, randomUUID } from "node:crypto";
import { setRequestAttributes } from "@statsify/logger";

const AUTH_ROLE_NAMES = Object.fromEntries(
  Object.entries(AuthRole).map(([name, role]) => [role, name])
);

export class AuthService {
  readonly #redis: RedisClient;

  constructor(redis: RedisClient) {
    this.#redis = redis;
  }

  async limited(apiKey: string, weight: number, role: AuthRole) {
    const hash = this.#hash(apiKey);

    const [name, ...keyInfo] = await Sentry.startSpan({ op: "redis", name: "get api key" }, () =>
      this.#redis.hmGet(`key:${hash}`, ["name", "role", "limit"])
    );

    if (name === null) throw new ORPCError("UNAUTHORIZED");

    const [apiKeyRole, apiKeyLimit] = keyInfo.map(Number);

    setRequestAttributes({
      "statsify.api.client": name,
      "statsify.api.role": AUTH_ROLE_NAMES[apiKeyRole],
    });

    if (apiKeyRole < role) throw new ORPCError("FORBIDDEN");

    const time = Date.now();
    const expirey = 60_000;
    const key = `ratelimit:${hash}`;

    const [, , window] = await Sentry.startSpan({ op: "redis", name: "rate limit" }, () =>
      this.#redis
        .multi()
        .zRemRangeByScore(key, 0, time - expirey)
        .zAdd(key, { score: time, value: `${randomUUID()}:${weight}` })
        .zRangeWithScores(key, 0, -1)
        .hIncrBy(`key:${hash}`, "requests", weight)
        .expire(key, expirey / 1000)
        .execAsPipelineTyped()
    );

    const weightedTotal = window.reduce((acc, { value }) => acc + Number(value.split(":")[1]), 0);
    const resetTime = 60_000 - (time - window[0].score);

    if (weightedTotal > apiKeyLimit) {
      setRequestAttributes({
        "statsify.api.ratelimit.limit": apiKeyLimit,
        "statsify.api.ratelimit.used": weightedTotal,
      });

      throw new ORPCError("TOO_MANY_REQUESTS");
    }

    return {
      used: weightedTotal,
      limit: apiKeyLimit,
      resetTime,
    };
  }

  async createKey({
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
    const hash = this.#hash(apiKey);

    await this.#redis.hSet(`key:${hash}`, {
      name,
      role,
      limit,
      requests: 0,
      createdAt: Date.now(),
    });

    return apiKey;
  }

  async getKey(apiKey: string): Promise<Key> {
    const hash = this.#hash(apiKey);
    const key = `ratelimit:${hash}`;

    const [[name, lifetimeRequests, limit], window] = await this.#redis
      .multi()
      .hmGet(`key:${hash}`, ["name", "requests", "limit"])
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

  #hash(apiKey: string): string {
    return createHash("sha256").update(apiKey).digest("hex");
  }
}
