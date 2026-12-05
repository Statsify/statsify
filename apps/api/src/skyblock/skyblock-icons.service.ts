/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Injectable, type OnModuleInit } from "@nestjs/common";
import { SkyBlockHeadsService } from "./skyblock-heads.service.js";
import { getItemIcon, setHeadSource } from "@statsify/skyblock/icons";
import type { IconSize } from "@statsify/skyblock/icon-key";
import type { ItemTexture } from "@statsify/skyblock";

export interface Icon {
  png: Buffer;
  standIn: boolean;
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

  async getIcon(texture: ItemTexture, size: IconSize, glint: boolean): Promise<Icon | undefined> {
    const icon = await getItemIcon(texture, { size, glint });
    if (!icon) return undefined;

    const png = await icon.canvas.toBuffer("png");
    return { png, standIn: icon.standIn };
  }
}
