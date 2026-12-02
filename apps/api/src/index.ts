/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import handlebars from "handlebars";
import packageJson from "../package.json" with { type: "json" };
import { AppModule } from "./app.module.js";
import { BadRequestException } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { Logger } from "@statsify/logger";
import { NestFactory } from "@nestjs/core";
import { SentryInterceptor } from "./sentry/index.js";
import { Severity, setGlobalOptions } from "@typegoose/typegoose";
import { cleanupOpenApiDoc, createZodValidationPipe } from "nestjs-zod";
import { config } from "@statsify/util";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import type { ZodError } from "zod";

const directory = import.meta.dirname;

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
  .addContentTypeParser("image/png", { parseAs: "buffer" }, (_, body, done) =>
    done(null, body)
  );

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

// Swagger/Redoc docs
const redoc = new DocumentBuilder()
  .setTitle("Statsify API")
  .setVersion(packageJson.version)
  .setDescription(
    "# Introduction\nThis is the official Statsify API documentation. [Website](https://statsify.net/) - [GitHub](https://github.com/Statsify/statsify)\n# Authentication\n\n<!-- ReDoc-Inject: <security-definitions> -->"
  )
  .addSecurity("ApiKey", {
    type: "apiKey",
    in: "header",
    name: "x-api-key",
  })
  .build();

// Fastify template renderer for Redoc
app.setViewEngine({
  engine: { handlebars },
  templates: join(directory, "..", "views"),
});

const document = SwaggerModule.createDocument(app, redoc);

SwaggerModule.setup("swagger", app, cleanupOpenApiDoc(document));

// Blue-green deploys run two copies at once, so each slot sets its own port
await app.listen(process.env.PORT ?? (await config("api.port")));

// Only after startup, so a failed start exits and the process gets restarted
process.on("uncaughtException", handleError);
process.on("unhandledRejection", handleError);
