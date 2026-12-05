/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { InternalServerErrorException } from "@nestjs/common";
import {
  REDIS_MODULE_CONNECTION,
  REDIS_MODULE_CONNECTION_TOKEN,
  REDIS_MODULE_OPTIONS_TOKEN,
} from "./redis.constants.js";
import { Redis } from "ioredis";
import type { RedisModuleOptions } from "./redis.interfaces.js";

export function getRedisOptionsToken(connection?: string): string {
  return `${connection || REDIS_MODULE_CONNECTION}_${REDIS_MODULE_OPTIONS_TOKEN}`;
}

export function getRedisConnectionToken(connection?: string): string {
  return `${connection || REDIS_MODULE_CONNECTION}_${REDIS_MODULE_CONNECTION_TOKEN}`;
}

export type RedisClient = Redis<"resp3">;

export function createRedisConnection(options: RedisModuleOptions): RedisClient {
  const config = { ...options.config, protocol: 3, replyMapping: "resp3" } as const;
  return config.url ? new Redis(config.url, config) : new Redis(config);
}

// ioredis resolves a pipeline even when its commands fail
export function pipelineValues(results: [error: Error | null, value: unknown][] | null) {
  if (!results) throw new InternalServerErrorException();

  return results.map(([error, value]) => {
    if (error) throw error;
    return value;
  });
}
