/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { RESP_TYPES, type RedisClientType, createClient } from "redis";
import { rootLogger } from "../logger.ts";

const logger = rootLogger.child({ context: "Redis" });

const BUFFER_TYPE_MAPPING = { [RESP_TYPES.BLOB_STRING]: Buffer };

export type RedisClient = Awaited<ReturnType<typeof createRedisConnection>>;
// oxlint-disable-next-line typescript/no-empty-object-type -- node-redis's own defaults
export type BufferRedisClient = RedisClientType<{}, {}, {}, 3, typeof BUFFER_TYPE_MAPPING>;

export async function createRedisConnection(url: string) {
  const client = createClient({ url });
  // Without a listener, node-redis throws on a dropped connection and crashes the process
  client.on("error", (error) => logger.error(error));
  await client.connect();
  return client;
}

export const withBuffers = (client: RedisClient): BufferRedisClient =>
  client.withTypeMapping(BUFFER_TYPE_MAPPING);
