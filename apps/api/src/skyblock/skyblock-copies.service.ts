/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type BufferRedisClient, type RedisClient, withBuffers } from "#redis";
import { HypixelUnavailableError } from "#hypixel";
import { Logger } from "@statsify/logger";
import { gunzipJson, gzipJson } from "./zip.ts";

export const FAILURE_BACKOFF = 60_000;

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
  readonly #logger = new Logger("SkyBlockCopiesService");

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
    if (copy && Date.now() - copy.fetchedAt <= maxAge && !isOutdated(copy)) return copy;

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

    if (copy && !isOutdated(copy)) {
      void refetch.catch((error) => this.#logger.error(error));
      return copy;
    }

    try {
      return await refetch;
    } catch (error) {
      if (!(error instanceof HypixelUnavailableError)) throw error;

      this.#logger.error(error);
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
