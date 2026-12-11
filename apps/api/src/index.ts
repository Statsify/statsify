/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

// Sets Typegoose's global options before the services build their models on import
import "./typegoose.ts";
import * as Sentry from "@sentry/node";
import mongoose from "mongoose";
import { Logger } from "@statsify/logger";
import { config } from "@statsify/config";
import { createApp } from "./app.ts";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { redis } from "#redis";

const logger = new Logger("api");
const handleError = logger.error.bind(logger);

const sentryDsn = await config("sentry.apiDsn", { required: false });

if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    integrations: [
      new Sentry.Integrations.Http({ tracing: false, breadcrumbs: true }),
      new Sentry.Integrations.Mongo({ useMongoose: true }),
    ],
    normalizeDepth: 3,
    tracesSampleRate: await config("sentry.tracesSampleRate"),
    environment: await config("environment"),
  });
}

const mediaRoot = await config("api.mediaRoot");

await mkdir(join(mediaRoot, "badges"), { recursive: true });

await mongoose.connect(await config("database.mongoUri"), {
  maxPoolSize: 200,
  minPoolSize: 20,
});
await redis.connect();

const app = createApp();

const host = "127.0.0.1";
const port = await config("api.port");

app.listen({ host, port }, () => {
  logger.log(`Listening on http://${host}:${port}`);
});

process.on("uncaughtException", handleError);
process.on("unhandledRejection", handleError);
