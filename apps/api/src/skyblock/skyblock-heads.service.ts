/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { RedisClient } from "#redis";
import type { SkinService } from "#skin";
import { minutesToSeconds } from "date-fns";
import { rootLogger } from "../logger.ts";

const FAILED_HEAD_CACHE_SECONDS = minutesToSeconds(5);

const logger = rootLogger.child({ context: "SkyBlockHeadsService" });

const failedHeadKey = (hash: string) => `skyblock:head:failed:${hash}`;

export class SkyBlockHeadsService {
  readonly #skinService: SkinService;
  readonly #redis: RedisClient;

  constructor(skinService: SkinService, redis: RedisClient) {
    this.#skinService = skinService;
    this.#redis = redis;
  }

  async getHead(hash: string): Promise<Buffer | undefined> {
    if ((await this.#redis.exists(failedHeadKey(hash))) > 0) return undefined;

    try {
      return await this.#skinService.getHeadTexture(hash);
    } catch (error) {
      logger.warn({ err: error, hash }, "Couldn't load a head skin");
      await this.#redis.set(failedHeadKey(hash), "1", {
        expiration: { type: "EX", value: FAILED_HEAD_CACHE_SECONDS },
      });

      return undefined;
    }
  }
}
