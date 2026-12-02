/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { CommandListener } from "#lib/command.listener";
import { CommandPoster, I18nLoaderService, loadCommands } from "@statsify/discord";
import { Container } from "typedi";
import { FontLoaderService } from "#services";
import { InteractionServer, RestClient, WebsocketShard } from "tiny-discord";
import { Logger } from "@statsify/logger";
import { VerifyCommand } from "#commands/verify.command";
import { config } from "@statsify/util";
import { join } from "node:path";

const directory = import.meta.dirname;

const logger = new Logger("discord-bot");
const handleError = logger.error.bind(logger);

const sentryDsn = await config("sentry.discordBotDsn", { required: false });

if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    integrations: [new Sentry.Integrations.Http({ tracing: false, breadcrumbs: true })],
    normalizeDepth: 3,
    tracesSampleRate: await config("sentry.tracesSampleRate"),
    environment: await config("environment"),
  });
}

await Promise.all(
  [I18nLoaderService, FontLoaderService].map((service) => Container.get(service).init())
);

const rest = new RestClient({ token: await config("discordBot.token"), timeout: 60 * 1000 });
Container.set(RestClient, rest);

const commands = await loadCommands(join(directory, "./commands"));

const poster = Container.get(CommandPoster);

await poster.post(
  commands,
  await config("discordBot.applicationId"),
  await config("discordBot.testingGuild", { required: false })
);

// Blue-green deploys run two copies at once, so each slot sets its own port
const port = process.env.PORT ?
  Number(process.env.PORT) :
  await config("discordBot.port", { required: false });

const listener = CommandListener.create(
  port ?
    new InteractionServer({ key: await config("discordBot.publicKey")! }) :
    new WebsocketShard({ token: await config("discordBot.token"), intents: 1 }),
  rest,
  commands,
  port
);

// Register universal component listeners that never reset
const verifyCommand = Container.get(VerifyCommand);
verifyCommand.registerComponentListeners(listener);

await listener.listen();

// Only after startup, so a failed start exits and the process gets restarted
process.on("uncaughtException", handleError);
process.on("unhandledRejection", handleError);
