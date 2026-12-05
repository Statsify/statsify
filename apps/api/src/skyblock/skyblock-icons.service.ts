/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { IMAGE_DOWNLOAD_TIMEOUT } from "@statsify/rendering";
import { InjectRedis } from "#redis";
import { Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { Logger } from "@statsify/logger";
import { Redis } from "ioredis";
import {
  SKIN_URL,
  getItemIcon,
  getTooltip,
  hasResourcePacks,
  refreshResourcePacks,
  setHeadSource,
} from "@statsify/skyblock/icons";
import { fetch } from "undici";
import { keepAliveAgent } from "#hypixel";
import type { IconSize } from "@statsify/skyblock/icon-key";
import type { Image } from "skia-canvas";
import type { ItemTexture, Rarity } from "@statsify/skyblock";

const HEAD_SECONDS = 30 * 24 * 60 * 60;
// A head that didn't load draws Steve this long before its skin is retried.
const FAILED_HEAD_SECONDS = 60 * 60;
const PACK_ICON_SECONDS = 10 * 60;

// The bot updates the packs, so the API only watches for a new generation.
const PACK_CHECK_MS = 60 * 1000;

const headKey = (hash: string) => `skyblock:head:${hash}`;
const failedHeadKey = (hash: string) => `skyblock:head:failed:${hash}`;

export interface Icon {
  png: Buffer;
  standIn: boolean;
  packs: boolean;
}

// A pack image changes with the packs, and before they load it's 1.8's.
export const packCacheControl = (packs: boolean) =>
  packs ? `public, max-age=${PACK_ICON_SECONDS}` : "no-store";

export function iconCacheControl(icon: Icon, legacy: boolean) {
  if (!legacy) return packCacheControl(icon.packs);
  return icon.standIn
    ? `public, max-age=${FAILED_HEAD_SECONDS}`
    : "public, max-age=31536000, immutable";
}

@Injectable()
export class SkyBlockIconsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("SkyBlockIconsService");
  private packCheck?: NodeJS.Timeout;

  private readonly redis: Redis;

  constructor(@InjectRedis() redis: Redis) {
    this.redis = redis;
  }

  async onModuleInit() {
    setHeadSource((hash, decode) => this.getHead(hash, decode));
    await this.refreshPacks();
    this.packCheck = setInterval(() => void this.refreshPacks(), PACK_CHECK_MS);
  }

  onModuleDestroy() {
    clearInterval(this.packCheck);
  }

  async getIcon(
    texture: ItemTexture,
    size: IconSize,
    glint: boolean,
    legacy: boolean
  ): Promise<Icon | undefined> {
    const packs = !legacy && hasResourcePacks();
    const icon = await getItemIcon(texture, { size, glint, legacy });
    if (!icon) return undefined;

    const png = await icon.canvas.toBuffer("png");
    return { png, standIn: icon.standIn, packs };
  }

  async getTooltip(rarity?: Rarity) {
    const packs = hasResourcePacks();
    const tooltip = await getTooltip(rarity);
    return { png: await tooltip.toBuffer("png"), packs };
  }

  private refreshPacks() {
    return refreshResourcePacks().catch((error) => this.logger.error(error));
  }

  private async getHead(
    hash: string,
    decode: (skin: Buffer) => Promise<Image>
  ): Promise<Image | undefined> {
    const [stored, failed] = await Promise.all([
      this.redis.getBuffer(headKey(hash)),
      this.redis.exists(failedHeadKey(hash)),
    ]);
    if (stored) return decode(stored);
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

    const image = skin && (await decode(skin).catch(() => undefined));
    if (!skin || !image) {
      await this.redis.set(failedHeadKey(hash), "1", "EX", FAILED_HEAD_SECONDS);
      return undefined;
    }

    await this.redis.set(headKey(hash), skin, "EX", HEAD_SECONDS);
    return image;
  }
}
