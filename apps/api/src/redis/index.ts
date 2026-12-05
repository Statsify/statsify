/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Logger } from "@statsify/logger";
import { RESP_TYPES, createClient } from "redis";

const logger = new Logger("Redis");

export type RedisClient = Awaited<ReturnType<typeof createRedisConnection>>;

export async function createRedisConnection(url: string) {
  const client = createClient({ url });
  // Without a listener, node-redis throws on a dropped connection and crashes the process
  client.on("error", (error) => logger.error(error));
  await client.connect();
  return client;
}

export const withBuffers = (client: RedisClient) =>
  client.withTypeMapping({ [RESP_TYPES.BLOB_STRING]: Buffer });

export type BufferRedisClient = ReturnType<typeof withBuffers>;
