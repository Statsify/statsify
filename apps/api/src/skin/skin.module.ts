/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Agent } from "node:https";
import { HttpModule } from "@nestjs/axios";
import { KEEP_ALIVE_AGENT_OPTIONS } from "#hypixel";
import { Module } from "@nestjs/common";
import { Skin } from "@statsify/schemas";
import { SkinController } from "./skin.controller.js";
import { SkinService } from "./skin.service.js";
import { TypegooseModule } from "@m8a/nestjs-typegoose";

@Module({
  imports: [
    TypegooseModule.forFeature([Skin]),
    HttpModule.register({ httpsAgent: new Agent(KEEP_ALIVE_AGENT_OPTIONS), timeout: 5000 }),
  ],
  controllers: [SkinController],
  providers: [SkinService],
})
export class SkinModule {}
