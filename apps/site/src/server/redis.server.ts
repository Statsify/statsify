/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { RESP_TYPES, createClient } from "redis";
import { onShutdown, shuttingDown } from "./shutdown.server";
import { setTimeout as sleep } from "node:timers/promises";
import { siteConfig } from "./config.server";

export type RedisClient = Awaited<ReturnType<typeof connect>>;

let client: Promise<RedisClient> | undefined;

// Opened on first use, so builds and tests never connect.
export async function redis(): Promise<RedisClient> {
  if (shuttingDown()) throw new Error("The site is shutting down");

  if (!client) {
    const { redisUrl } = await siteConfig();
    client ??= connect(redisUrl);
  }

  return client;
}

async function connect(url: string) {
  const connection = createClient({ url, disableOfflineQueue: true }).withTypeMapping({
    [RESP_TYPES.BLOB_STRING]: Buffer,
  });
  // Without a listener, node-redis throws on a dropped connection and crashes the process
  connection.on("error", (error) => console.error(error));
  onShutdown(() => disconnect(connection));
  await connection.connect();
  return connection;
}

async function disconnect(connection: RedisClient) {
  await Promise.race([connection.close(), sleep(500, undefined, { ref: false })]).catch(
    () => undefined
  );
  connection.destroy();
}
