/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { APP_FILTER } from "@nestjs/core";
import { AppController } from "./app.controller.js";
import { AuthModule } from "#auth";
import { CommandsModule } from "#commands";
import { GuildModule } from "#guild";
import { HypixelResourcesModule } from "#hypixel-resources";
import { Module } from "@nestjs/common";
import { PlayerModule } from "#player";
import { RedisModule } from "#redis";
import { SentryGlobalFilter, SentryModule } from "@sentry/nestjs/setup";
import { SessionModule } from "#session";
import { SkinModule } from "#skin";
import { TerminusModule } from "@nestjs/terminus";
import { TypegooseModule } from "@m8a/nestjs-typegoose";
import { UserModule } from "#user";
import { config } from "@statsify/config";

const mongoUri = await config("database.mongoUri");
const redisUrl = await config("database.redisUrl");

@Module({
  imports: [
    SentryModule.forRoot(),
    TypegooseModule.forRootAsync({
      useFactory: () => ({
        uri: mongoUri,
        maxPoolSize: 200,
        minPoolSize: 20,
      }),
    }),
    RedisModule.forRoot({
      config: {
        url: redisUrl,
      },
    }),
    PlayerModule,
    GuildModule,
    HypixelResourcesModule,
    SkinModule,
    SessionModule,
    AuthModule,
    UserModule,
    CommandsModule,
    TerminusModule,
  ],
  controllers: [AppController],
  providers: [{ provide: APP_FILTER, useClass: SentryGlobalFilter }],
})
export class AppModule {}
