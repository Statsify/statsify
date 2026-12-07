/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole } from "@statsify/contract";
import { Key } from "@statsify/schemas";
import { Logger } from "@statsify/logger";
import { ORPCError } from "@orpc/server";
import type { RedisClient } from "#redis";
import { createHash, randomUUID } from "node:crypto";

export class AuthService {
  readonly #logger = new Logger("AuthGuard");
  readonly #redis: RedisClient;

  constructor(redis: RedisClient) {
    this.#redis = redis;
  }

  async limited(apiKey: string, weight: number, role: AuthRole, siteUnlimited: boolean) {
    const hash = this.#hash(apiKey);

    const [name, ...keyInfo] = await this.#redis.hmGet(`key:${hash}`, ["name", "role", "limit"]);

    if (name === null) throw new ORPCError("UNAUTHORIZED");

    const [apiKeyRole, apiKeyLimit] = keyInfo.map(Number);

    if (apiKeyRole < role) throw new ORPCError("FORBIDDEN");

    if (siteUnlimited && apiKeyRole === AuthRole.SITE) {
      await this.#redis.hIncrBy(`key:${hash}`, "requests", weight);
      return { used: 0, limit: apiKeyLimit, resetTime: 0 };
    }

    const time = Date.now();
    const expirey = 60_000;
    const key = `ratelimit:${hash}`;

    const [, , window] = await this.#redis
      .multi()
      .zRemRangeByScore(key, 0, time - expirey)
      .zAdd(key, { score: time, value: `${randomUUID()}:${weight}` })
      .zRangeWithScores(key, 0, -1)
      .hIncrBy(`key:${hash}`, "requests", weight)
      .expire(key, expirey / 1000)
      .execAsPipelineTyped();

    const weightedTotal = window.reduce((acc, { value }) => acc + Number(value.split(":")[1]), 0);
    const resetTime = 60_000 - (time - window[0].score);

    if (weightedTotal > apiKeyLimit) {
      this.#logger.warn(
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
