/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type BufferRedisClient, type RedisClient, withBuffers } from "#redis";
import { IMAGE_DOWNLOAD_TIMEOUT, loadImage } from "@statsify/rendering";
import { Logger } from "@statsify/logger";
import { SKIN_URL } from "@statsify/skyblock/icons";
import { fetch } from "undici";
import { keepAliveAgent } from "#hypixel";

// A skin texture's URL is its hash, so a stored skin never goes stale.
const HEAD_SECONDS = 30 * 24 * 60 * 60;
const FAILED_HEAD_SECONDS = 5 * 60;

const headKey = (hash: string) => `skyblock:head:${hash}`;
const failedHeadKey = (hash: string) => `skyblock:head:failed:${hash}`;

export class SkyBlockHeadsService {
  readonly #logger = new Logger("SkyBlockHeadsService");

  readonly #redis: RedisClient;
  readonly #buffers: BufferRedisClient;

  constructor(redis: RedisClient) {
    this.#redis = redis;
    this.#buffers = withBuffers(redis);
  }

  async getHead(hash: string): Promise<Buffer | undefined> {
    const [stored, failed] = await Promise.all([
      this.#buffers.get(headKey(hash)),
      this.#redis.exists(failedHeadKey(hash)),
    ]);
    if (stored) return stored;
    if (failed) return undefined;

    const skin = await fetch(`${SKIN_URL}${hash}`, {
      dispatcher: keepAliveAgent,
      signal: AbortSignal.timeout(IMAGE_DOWNLOAD_TIMEOUT),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Request failed with status code ${response.status}`);
        return Buffer.from(await response.arrayBuffer());
      })
      .catch((error) => {
        this.#logger.warn(`Couldn't load the head ${hash}: ${String(error)}`);
        return undefined;
      });

    const image = skin && (await loadImage(skin).catch(() => undefined));
    if (!skin || !image) {
      await this.#redis.set(failedHeadKey(hash), "1", {
        expiration: { type: "EX", value: FAILED_HEAD_SECONDS },
      });
      return undefined;
    }

    await this.#redis.set(headKey(hash), skin, {
      expiration: { type: "EX", value: HEAD_SECONDS },
    });
    return skin;
  }
}
