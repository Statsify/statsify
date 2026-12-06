/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { createClient } from "redis";

export type RedisClient = Awaited<ReturnType<typeof createRedisConnection>>;

export async function createRedisConnection(url: string) {
  const client = createClient({ url });
  await client.connect();
  return client;
}
