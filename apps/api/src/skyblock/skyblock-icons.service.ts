/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { FAILED_HEAD_SECONDS, SkyBlockHeadsService } from "./skyblock-heads.service.js";
import { Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { Logger } from "@statsify/logger";
import {
  getItemIcon,
  getTooltip,
  hasResourcePacks,
  refreshResourcePacks,
  setHeadSource,
} from "@statsify/skyblock/icons";
import type { IconSize } from "@statsify/skyblock/icon-key";
import type { ItemTexture, Rarity } from "@statsify/skyblock";

const PACK_ICON_SECONDS = 10 * 60;

// The bot updates the packs, so the API only watches for a new generation.
const PACK_CHECK_MS = 60 * 1000;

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

  private readonly headsService: SkyBlockHeadsService;

  constructor(headsService: SkyBlockHeadsService) {
    this.headsService = headsService;
  }

  async onModuleInit() {
    setHeadSource((hash) => this.headsService.getHead(hash));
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
}
