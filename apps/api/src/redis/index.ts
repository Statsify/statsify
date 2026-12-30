/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { createClient } from "redis";
import { rootLogger } from "../logger.ts";

const logger = rootLogger.child({ context: "Redis" });

export type RedisClient = Awaited<ReturnType<typeof createRedisConnection>>;

export async function createRedisConnection(url: string) {
  const client = createClient({ url });
  // Without a listener, node-redis throws on a dropped connection and crashes the process
  client.on("error", (error) => logger.error(error));
  await client.connect();
  return client;
}
