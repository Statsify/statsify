/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/nestjs";
import { AuthRole } from "./auth.role.js";
import {
  ForbiddenException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from "@nestjs/common";
import { InjectRedis, type RedisClient } from "#redis";
import { Key } from "@statsify/schemas";
import { setRequestAttributes } from "@statsify/logger";
import { createHash, randomUUID } from "node:crypto";

const AUTH_ROLE_NAMES = Object.fromEntries(
  Object.entries(AuthRole).map(([name, role]) => [role, name])
);

@Injectable()
export class AuthService {
  private readonly redis: RedisClient;

  constructor(@InjectRedis() redis: RedisClient) {
    this.redis = redis;
  }

  async limited(apiKey: string, weight: number, role: AuthRole) {
    const hash = this.hash(apiKey);

    const [name, ...keyInfo] = await Sentry.startSpan({ op: "redis", name: "get api key" }, () =>
      this.redis.hmget(`key:${hash}`, "name", "role", "limit")
    );

    if (name === null) throw new UnauthorizedException();

    const [apiKeyRole, apiKeyLimit] = keyInfo.map(Number);

    setRequestAttributes({
      "statsify.api.client": name,
      "statsify.api.role": AUTH_ROLE_NAMES[apiKeyRole],
    });

    if (apiKeyRole < role) throw new ForbiddenException();

    const pipeline = this.redis.pipeline();

    const time = Date.now();
    const expirey = 60_000;

    const key = `ratelimit:${hash}`;

    pipeline.zremrangebyscore(key, 0, time - expirey);
    pipeline.zadd(key, time, `${randomUUID()}:${weight}`);
    pipeline.zrange(key, 0, -1, "WITHSCORES");
    pipeline.hincrby(`key:${hash}`, "requests", weight);
    pipeline.expire(key, expirey / 1000);

    const pipelineResult = await Sentry.startSpan({ op: "redis", name: "rate limit" }, () =>
      pipeline.exec()
    );

    if (!pipelineResult) throw new InternalServerErrorException();

    const requests = pipelineResult[2];

    if (requests[0]) throw new InternalServerErrorException();

    const window = requests[1] as [member: string, score: number][];

    const weightedTotal = window.reduce((acc, [member]) => acc + Number(member.split(":")[1]), 0);

    const resetTime = 60_000 - (time - window[0][1]);

    if (weightedTotal > apiKeyLimit) throw new HttpException("Too Many Requests", 429);

    return {
      canActivate: true,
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
    const hash = this.hash(apiKey);

    await this.redis.hmset(
      `key:${hash}`,
      "name",
      name,
      "role",
      role,
      "limit",
      limit,
      "requests",
      0,
      "createdAt",
      Date.now()
    );

    return apiKey;
  }

  async getKey(apiKey: string): Promise<Key> {
    const hash = this.hash(apiKey);
    const key = `ratelimit:${hash}`;

    const pipeline = this.redis.pipeline();
    pipeline.hmget(`key:${hash}`, "name", "requests", "limit");
    pipeline.zrange(key, 0, -1, "WITHSCORES");

    const pipelineResult = await pipeline.exec();

    if (!pipelineResult) throw new InternalServerErrorException();

    const [keydata, requests] = pipelineResult;

    const [name, lifetimeRequests, limit] = keydata[1] as [string, number, number];

    const window = requests[1] as [member: string, score: number][];

    const recentRequests = window.reduce((acc, [member]) => acc + Number(member.split(":")[1]), 0);

    const time = Date.now();

    const resetTime = 60_000 - (time - Number(window[0]?.[1]));

    return {
      name,
      lifetimeRequests: Number(lifetimeRequests),
      recentRequests,
      resetTime,
      limit: Number(limit),
    };
  }

  private hash(apiKey: string): string {
    return createHash("sha256").update(apiKey).digest("hex");
  }
}
