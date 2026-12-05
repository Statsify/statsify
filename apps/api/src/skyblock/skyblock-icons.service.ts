/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { IMAGE_DOWNLOAD_TIMEOUT, loadImage } from "@statsify/rendering";
import { InjectRedis } from "#redis";
import { Injectable, type OnModuleInit } from "@nestjs/common";
import { Logger } from "@statsify/logger";
import { Redis } from "ioredis";
import { SKIN_URL, getItemIcon, setHeadSource } from "@statsify/skyblock/icons";
import { fetch } from "undici";
import { keepAliveAgent } from "#hypixel";
import type { IconSize } from "@statsify/skyblock/icon-key";
import type { Image } from "skia-canvas";
import type { ItemTexture } from "@statsify/skyblock";

const HEAD_SECONDS = 30 * 24 * 60 * 60;
// A head that didn't load draws Steve this long before its skin is retried.
export const FAILED_HEAD_SECONDS = 60 * 60;

const headKey = (hash: string) => `skyblock:head:${hash}`;
const failedHeadKey = (hash: string) => `skyblock:head:failed:${hash}`;

export interface Icon {
  png: Buffer;
  standIn: boolean;
}

@Injectable()
export class SkyBlockIconsService implements OnModuleInit {
  private readonly logger = new Logger("SkyBlockIconsService");

  private readonly redis: Redis;

  constructor(@InjectRedis() redis: Redis) {
    this.redis = redis;
  }

  onModuleInit() {
    setHeadSource((hash) => this.getHead(hash));
  }

  async getIcon(texture: ItemTexture, size: IconSize, glint: boolean): Promise<Icon | undefined> {
    const icon = await getItemIcon(texture, { size, glint });
    if (!icon) return undefined;

    const png = await icon.canvas.toBuffer("png");
    return { png, standIn: icon.standIn };
  }

  private async getHead(hash: string): Promise<Image | undefined> {
    const [stored, failed] = await Promise.all([
      this.redis.getBuffer(headKey(hash)),
      this.redis.exists(failedHeadKey(hash)),
    ]);
    if (stored) return loadImage(stored);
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
        this.logger.warn(`Couldn't load the head ${hash}: ${String(error)}`);
        return undefined;
      });

    const image = skin && (await loadImage(skin).catch(() => undefined));
    if (!skin || !image) {
      await this.redis.set(failedHeadKey(hash), "1", "EX", FAILED_HEAD_SECONDS);
      return undefined;
    }

    await this.redis.set(headKey(hash), skin, "EX", HEAD_SECONDS);
    return image;
  }
}
