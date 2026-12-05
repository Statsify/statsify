/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { AppModule } from "./app.module.js";
import { BadRequestException } from "@nestjs/common";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { Logger } from "@statsify/logger";
import { NestFactory } from "@nestjs/core";
import { SentryInterceptor } from "./sentry/index.js";
import { Severity, setGlobalOptions } from "@typegoose/typegoose";
import { config } from "@statsify/config";
import { createZodValidationPipe } from "nestjs-zod";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import type { ZodError } from "zod";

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

// Removes the `_id` fields created from sub classes of documents
setGlobalOptions({
  options: { allowMixed: Severity.ALLOW },
  schemaOptions: { _id: false },
});

const adapter = new FastifyAdapter({ bodyLimit: 5e6 });

// This parses the content for when PNGs are sent to the API
adapter
  .getInstance()
  .addContentTypeParser("image/png", { parseAs: "buffer" }, (_, body, done) => done(null, body));

const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, {
  logger: new Logger(),
});

const ZodValidationPipe = createZodValidationPipe({
  createValidationException: (error) =>
    new BadRequestException(
      (error as ZodError).issues.map(({ path, message }) =>
        path.length > 0 ? `${path.join(".")}: ${message}` : message
      )
    ),
});

app.useGlobalPipes(new ZodValidationPipe());

// Sentry
app.useGlobalInterceptors(new SentryInterceptor());

await app.listen(await config("api.port"));

process.on("uncaughtException", handleError);
process.on("unhandledRejection", handleError);
