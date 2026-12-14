/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { API } from "@discordjs/core/http-only";
import { Client } from "@discordjs/core";
import { CommandListener } from "#lib";
import {
  CommandPoster,
  I18nLoaderService,
  Interaction,
  loadCommands,
  loadEvents,
} from "@statsify/discord";
import { Container } from "typedi";
import { FontLoaderService, MongoLoaderService, TagService, TicketService } from "#services";
import { GatewayDispatchEvents, GatewayIntentBits } from "discord-api-types/v10";
import { Logger } from "@statsify/logger";
import { REST } from "@discordjs/rest";
import { WebSocketManager, WebSocketShardEvents } from "@discordjs/ws";
import { config } from "@statsify/config";
import { join } from "node:path";
import { setGlobalOptions } from "@typegoose/typegoose";
import "reflect-metadata";

const directory = import.meta.dirname;

const logger = new Logger("support-bot");

setGlobalOptions({ schemaOptions: { _id: false } });

const token = await config("supportBot.token");
const rest = new REST().setToken(token);
const api = new API(rest);
Container.set(API, api);

await Promise.all(
  [I18nLoaderService, FontLoaderService, MongoLoaderService].map((service) =>
    Container.get(service).init()
  )
);

const commands = await loadCommands(join(directory, "./commands"));

const tags = await Container.get(TagService).fetch();
for (const tag of tags) {
  commands.set(tag.name, tag);
}

const poster = Container.get(CommandPoster);

await poster.post(
  commands,
  await config("supportBot.applicationId"),
  await config("supportBot.guild")
);

const gateway = new WebSocketManager({
  token,
  intents:
    GatewayIntentBits.Guilds | GatewayIntentBits.GuildMessages | GatewayIntentBits.GuildMembers,
  rest,
});

const client = new Client({ rest, gateway });

await loadEvents(client, join(directory, "./events"));
const listener = CommandListener.create(commands);
Container.get(TicketService).init();

client.on(GatewayDispatchEvents.InteractionCreate, ({ data }) =>
  listener.onInteraction(new Interaction(api, data))
);

client.on(GatewayDispatchEvents.Ready, ({ data }) =>
  logger.log(`Connected to the gateway as ${data.user.username}`)
);

gateway.on(WebSocketShardEvents.Error, (error) => logger.error(error));
await gateway.connect();

process.on("uncaughtException", (error) => logger.error(error));
process.on("unhandledRejection", (reason) => logger.error(reason));
