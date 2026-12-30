/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import mongoose from "mongoose";
import { Logger } from "@statsify/logger";
import { Severity, getModelForClass, setGlobalOptions } from "@typegoose/typegoose";
import { config } from "@statsify/config";
import { createApp } from "./app.ts";
import { createRedisConnection } from "./redis.ts";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import {
  Commands,
  Guild,
  Player,
  Session,
  Skin,
  Tag,
  Ticket,
  User,
  VerifyCode,
} from "@statsify/schemas";

const logger = new Logger("api");

const mediaRoot = await config("api.mediaRoot");

await mkdir(join(mediaRoot, "badges"), { recursive: true });

// Removes the _id fields created from sub classes of documents
setGlobalOptions({
  options: { allowMixed: Severity.ALLOW },
  schemaOptions: { _id: false },
});

const { connection: mongo } = await mongoose.connect(await config("database.mongoUri"));
const redis = await createRedisConnection(await config("database.redisUrl"));

const app = createApp({
  mongo,
  redis,
  commands: getModelForClass(Commands),
  guilds: getModelForClass(Guild),
  players: getModelForClass(Player),
  sessions: getModelForClass(Session),
  skins: getModelForClass(Skin),
  tags: getModelForClass(Tag),
  tickets: getModelForClass(Ticket),
  users: getModelForClass(User),
  verifyCodes: getModelForClass(VerifyCode),
});

const host = "127.0.0.1";
const port = await config("api.port");

app.listen({ host, port }, () => {
  logger.log(`Listening on http://${host}:${port}`);
});

process.on("uncaughtException", (error) => logger.error(error));
process.on("unhandledRejection", (reason) => logger.error(reason));
