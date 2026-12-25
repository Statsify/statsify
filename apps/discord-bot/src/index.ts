/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { API } from "@discordjs/core/http-only";
import { Client } from "@discordjs/core";
import { CommandListener } from "#lib/command.listener";
import {
  CommandPoster,
  I18nLoaderService,
  Interaction,
  InteractionServer,
  loadCommands,
} from "@statsify/discord";
import { Container } from "typedi";
import { FontLoaderService } from "#services";
import { GatewayDispatchEvents, GatewayIntentBits } from "discord-api-types/v10";
import { REST } from "@discordjs/rest";
import { createLogger } from "@statsify/logger";
import { VerifyCommand } from "#commands/verify.command";
import { WebSocketManager, WebSocketShardEvents } from "@discordjs/ws";
import { config } from "@statsify/config";
import { join } from "node:path";

const DISCORD_REQUEST_TIMEOUT = 60_000;

const directory = import.meta.dirname;

const logger = createLogger("discord-bot");

await Promise.all(
  [I18nLoaderService, FontLoaderService].map((service) => Container.get(service).init())
);

const token = await config("discordBot.token");
const rest = new REST({ timeout: DISCORD_REQUEST_TIMEOUT }).setToken(token);
const api = new API(rest);
Container.set(API, api);

const commands = await loadCommands(join(directory, "./commands"));

const poster = Container.get(CommandPoster);

await poster.post(
  commands,
  await config("discordBot.applicationId"),
  await config("discordBot.testingGuild", { required: false })
);

const listener = CommandListener.create(commands);

// Register universal component listeners that never reset
const verifyCommand = Container.get(VerifyCommand);
verifyCommand.registerComponentListeners(listener);

const port = await config("discordBot.port", { required: false });

if (port) {
  const server = new InteractionServer(await config("discordBot.publicKey"), (data, respond) =>
    listener.onInteraction(new Interaction(api, data, respond))
  );

  await server.listen(port);
} else {
  const gateway = new WebSocketManager({ token, intents: GatewayIntentBits.Guilds, rest });
  const client = new Client({ rest, gateway });

  client.on(GatewayDispatchEvents.InteractionCreate, ({ data }) =>
    listener.onInteraction(new Interaction(api, data))
  );

  client.on(GatewayDispatchEvents.Ready, ({ data }) =>
    logger.info(`Connected to the gateway as ${data.user.username}`)
  );

  gateway.on(WebSocketShardEvents.Error, (error) => logger.error(error));
  await gateway.connect();
}

process.on("uncaughtException", (error) => logger.error(error));
process.on("unhandledRejection", (reason) => logger.error(reason));
