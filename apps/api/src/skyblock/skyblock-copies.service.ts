/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type BufferRedisClient, type RedisClient, withBuffers } from "#redis";
import { HypixelUnavailableError } from "#hypixel";
import { gunzipJson, gzipJson } from "./zip.ts";
import { rootLogger } from "../logger.ts";
import type { Logger } from "@statsify/logger";

export const FAILURE_BACKOFF = 60_000;

const logger = rootLogger.child({ context: "SkyBlockCopiesService" });

export function logFailure(error: unknown, serviceLogger: Logger) {
  if (error instanceof HypixelUnavailableError) serviceLogger.warn(error);
  else serviceLogger.error(error);
}

export interface Copy<T> {
  value: T;
  fetchedAt: number;
}

interface CopyOptions<T> {
  maxAge: number;
  fetch: () => Promise<T>;
  last?: Copy<T>;
  isOutdated?: (copy: Copy<T>) => boolean;
}

export class SkyBlockCopiesService {
  readonly #redis: RedisClient;
  readonly #buffers: BufferRedisClient;

  constructor(redis: RedisClient) {
    this.#redis = redis;
    this.#buffers = withBuffers(redis);
  }

  // An outdated copy waits for the refetch, and stays if the refetch fails.
  async get<T>(
    key: string,
    { maxAge, fetch, last, isOutdated = () => false }: CopyOptions<T>
  ): Promise<Copy<T> | undefined> {
    const copy = (await this.#readNewer<T>(key, last?.fetchedAt)) ?? last;

    const isUsable = copy !== undefined && !isOutdated(copy);

    if (isUsable && Date.now() - copy.fetchedAt <= maxAge) return copy;

    const claimed = await this.#redis.set(`skyblock:refetch:${key}`, "1", {
      condition: "NX",
      expiration: { type: "PX", value: FAILURE_BACKOFF },
    });

    if (claimed === null) return copy;

    const refetch = fetch().then(async (value) => {
      const fetched = { value, fetchedAt: Date.now() };
      await this.#redis.hSet(key, { data: await gzipJson(value), fetchedAt: fetched.fetchedAt });
      return fetched;
    });

    if (isUsable) {
      void refetch.catch((error) => logFailure(error, logger));
      return copy;
    }

    try {
      return await refetch;
    } catch (error) {
      if (!(error instanceof HypixelUnavailableError)) throw error;

      logger.warn(error);
      return copy;
    }
  }

  async #readNewer<T>(key: string, since = 0): Promise<Copy<T> | undefined> {
    const fetchedAt = Number(await this.#redis.hGet(key, "fetchedAt"));

    if (!(fetchedAt > since)) return;

    const data = await this.#buffers.hGet(key, "data");

    if (!data) return;

    return { value: await gunzipJson<T>(data), fetchedAt };
  }
}
