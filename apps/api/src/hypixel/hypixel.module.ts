/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { HypixelService } from "./hypixel.service.js";
import { Module } from "@nestjs/common";

@Module({
  providers: [HypixelService],
  exports: [HypixelService],
})
export class HypixelModule {}
