/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { CommandListener } from "#lib/command.listener";
import {
  CommandPoster,
  I18nLoaderService,
  loadCommands,
  parseDiscordResponse,
} from "@statsify/discord";
import { Container } from "typedi";
import { FontLoaderService } from "#services";
import { InteractionServer, RestClient, WebsocketShard } from "tiny-discord";
import { createLogger } from "@statsify/logger";
import { VerifyCommand } from "#commands/verify.command";
import { analytics } from "@statsify/analytics";
import { config } from "@statsify/config";
import { join } from "node:path";
import type { APIApplication } from "discord-api-types/v10";

const directory = import.meta.dirname;

const logger = createLogger("discord-bot");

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

const port = await config("discordBot.port", { required: false });

const listener = CommandListener.create(
  port
    ? new InteractionServer({ key: await config("discordBot.publicKey")! })
    : new WebsocketShard({ token: await config("discordBot.token"), intents: 1 }),
  rest,
  commands
);

// Register universal component listeners that never reset
const verifyCommand = Container.get(VerifyCommand);
verifyCommand.registerComponentListeners(listener);

await listener.listen();

process.on("uncaughtException", (error) => logger.error(error));
process.on("unhandledRejection", (reason) => logger.error(reason));

if (analytics) {
  try {
    const application = parseDiscordResponse<APIApplication>(await rest.get("/applications/@me"));

    analytics.capture({
      event: "bot started",
      properties: {
        server_count: application.approximate_guild_count,
        user_install_count: application.approximate_user_install_count,
      },
    });
  } catch (error) {
    logger.error(error);
  }
}
