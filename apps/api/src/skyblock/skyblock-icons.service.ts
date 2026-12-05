/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { FAILED_HEAD_SECONDS, SkyBlockHeadsService } from "./skyblock-heads.service.js";
import { Injectable, type OnModuleInit } from "@nestjs/common";
import { getItemIcon, getTooltip, hasResourcePacks, setHeadSource } from "@statsify/skyblock/icons";
import type { IconSize } from "@statsify/skyblock/icon-key";
import type { ItemTexture, Rarity } from "@statsify/skyblock";

const PACK_ICON_SECONDS = 10 * 60;

export interface Icon {
  png: Buffer;
  standIn: boolean;
  packs: boolean;
}

// A pack image changes with the packs, and without them it's 1.8's.
export const packCacheControl = (packs: boolean) =>
  packs ? `public, max-age=${PACK_ICON_SECONDS}` : "no-store";

export function iconCacheControl(icon: Icon, legacy: boolean) {
  if (!legacy) return packCacheControl(icon.packs);
  return icon.standIn
    ? `public, max-age=${FAILED_HEAD_SECONDS}`
    : "public, max-age=31536000, immutable";
}

@Injectable()
export class SkyBlockIconsService implements OnModuleInit {
  private readonly headsService: SkyBlockHeadsService;

  constructor(headsService: SkyBlockHeadsService) {
    this.headsService = headsService;
  }

  onModuleInit() {
    setHeadSource((hash) => this.headsService.getHead(hash));
  }

  async getIcon(
    texture: ItemTexture,
    size: IconSize,
    glint: boolean,
    legacy: boolean
  ): Promise<Icon | undefined> {
    const [packs, icon] = await Promise.all([
      hasResourcePacks(),
      getItemIcon(texture, { size, glint, legacy }),
    ]);
    if (!icon) return undefined;

    return { ...icon, packs: !legacy && packs };
  }

  async getTooltip(rarity?: Rarity) {
    const [packs, png] = await Promise.all([hasResourcePacks(), getTooltip(rarity)]);
    return { png, packs };
  }
}
