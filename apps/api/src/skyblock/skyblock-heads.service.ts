/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type BufferRedisClient, type RedisClient, withBuffers } from "#redis";
import { loadImage } from "@statsify/rendering";
import { requestTexture } from "#skin";
import { rootLogger } from "../logger.ts";
import { minutesToSeconds } from "date-fns";
import { secondsInDay } from "date-fns/constants";

const SKIN_URL = "https://textures.minecraft.net/texture/";
const HEAD_CACHE_SECONDS = 30 * secondsInDay;
const FAILED_HEAD_CACHE_SECONDS = minutesToSeconds(5);

const logger = rootLogger.child({ context: "SkyBlockHeadsService" });

const headKey = (hash: string) => `skyblock:head:${hash}`;
const failedHeadKey = (hash: string) => `skyblock:head:failed:${hash}`;

export class SkyBlockHeadsService {
  readonly #redis: BufferRedisClient;

  constructor(redis: RedisClient) {
    this.#redis = withBuffers(redis);
  }

  async getHead(hash: string): Promise<Buffer | undefined> {
    const [stored, failed] = await this.#redis
      .multi()
      .get(headKey(hash))
      .exists(failedHeadKey(hash))
      .execAsPipelineTyped();

    if (stored) return stored;
    if (failed > 0) return undefined;

    const skin = await requestTexture(`${SKIN_URL}${hash}`).catch((error) => {
      logger.warn({ err: error, hash }, "Couldn't load a head skin");
      return undefined;
    });

    const image = skin && (await loadImage(skin).catch(() => undefined));

    if (!skin || !image) {
      await this.#redis.set(failedHeadKey(hash), "1", {
        expiration: { type: "EX", value: FAILED_HEAD_CACHE_SECONDS },
      });
      return undefined;
    }

    await this.#redis.set(headKey(hash), skin, {
      expiration: { type: "EX", value: HEAD_CACHE_SECONDS },
    });

    return skin;
  }
}
