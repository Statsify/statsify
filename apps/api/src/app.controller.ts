/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { Connection } from "mongoose";
import { Controller, Get } from "@nestjs/common";
import {
  HealthCheck,
  HealthCheckService,
  HealthIndicatorService,
  MongooseHealthIndicator,
} from "@nestjs/terminus";
import { InjectConnection } from "@m8a/nestjs-typegoose";
import { InjectRedis, type RedisClient } from "#redis";

const PING_TIMEOUT = 2000;
// oxlint-disable-next-line prefer-nullish-coalescing -- the release can be an empty string
const VERSION = process.env.SENTRY_RELEASE || "dev";

@Controller("/")
export class AppController {
  private readonly connection: Connection;
  private readonly redis: RedisClient;
  private readonly health: HealthCheckService;
  private readonly healthIndicator: HealthIndicatorService;
  private readonly mongoose: MongooseHealthIndicator;

  constructor(
    @InjectConnection() connection: Connection,
    @InjectRedis() redis: RedisClient,
    health: HealthCheckService,
    healthIndicator: HealthIndicatorService,
    mongoose: MongooseHealthIndicator
  ) {
    this.connection = connection;
    this.redis = redis;
    this.health = health;
    this.healthIndicator = healthIndicator;
    this.mongoose = mongoose;
  }

  @Get("healthz")
  @HealthCheck()
  healthz() {
    return this.health.check([
      () =>
        this.mongoose.pingCheck("mongo", { connection: this.connection }).withTimeout(PING_TIMEOUT),
      () =>
        this.healthIndicator
          .check("redis")
          .attempt(() => this.redis.ping())
          .withTimeout(PING_TIMEOUT),
    ]);
  }

  @Get()
  root() {
    return { version: VERSION, uptime: Math.floor(process.uptime()) };
  }
}
