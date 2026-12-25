/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import {
  type APIApplicationCommandInteractionDataBasicOption,
  type APIUser,
  ApplicationCommandOptionType,
  GatewayDispatchEvents,
  InteractionResponseType,
} from "discord-api-types/v10";
import { CommandContext } from "./command.context.js";
import { ErrorMessage } from "#util/error.message";
import { type IMessage, Message } from "#messages";
import { Interaction, type InteractionAttachment } from "#interaction";
import {
  type Logger,
  getRequestAttributes,
  recordError,
  setDefaultOutcome,
  setRequestAttributes,
  tagRequestAttributes,
  withRequestEvent,
} from "@statsify/logger";
import { TextArgument } from "#arguments";
import { User, UserTier } from "@statsify/schemas";
import { getAssetPath, getLogoPath } from "@statsify/assets";
import { readFileSync } from "node:fs";
import type { CommandResolvable } from "./command.resolvable.js";
import type { InteractionServer, RestClient, WebsocketShard } from "tiny-discord";
import { rootLogger } from "../logger.js";

declare module "@statsify/logger" {
  interface RequestAttributes {
    "discord.interaction.type"?: string;
    "discord.interaction.ack_ms"?: number;
    "discord.gateway.event"?: string;
    "discord.command"?: string;
    "discord.guild.id"?: string;
    "discord.locale"?: string;
    "statsify.locale"?: string;
    "statsify.user.tier"?: string;
    "statsify.user.uuid"?: string;
    "statsify.player"?: string;
    "statsify.guild"?: string;
    "statsify.lookup.type"?: string;
    "statsify.message.reason"?: string;
  }
}

tagRequestAttributes([
  "discord.command",
  "discord.guild.id",
  "discord.locale",
  "statsify.locale",
  "statsify.user.tier",
  "statsify.user.uuid",
  "statsify.player",
  "statsify.guild",
  "statsify.lookup.type",
]);

export type InteractionHook = (
  interaction: Interaction
) => InteractionServer.InteractionReply | undefined | Promise<any>;

export type CommandPrecondition = () => void;

type InteractionHandling = [
  response: InteractionServer.InteractionReply | Promise<InteractionServer.InteractionReply>,
  work?: void | Promise<unknown>,
];

export interface ExecuteCommandOptions {
  commandName: string;
  command: CommandResolvable;
  context: CommandContext;
  preconditions?: CommandPrecondition[];
  message?: IMessage | Message;
}

export abstract class AbstractCommandListener {
  protected hooks: Map<
    string,
    { hook: InteractionHook; command?: string; userId?: string | number; tier?: string }
  >;
  protected readonly logger: Logger = rootLogger.child({ context: "CommandListener" });
  #client: WebsocketShard | InteractionServer;
  #rest: RestClient;
  protected commands: Map<string, CommandResolvable>;
  #applicationId: string;
  #port?: number;

  protected constructor(
    client: InteractionServer,
    rest: RestClient,
    commands: Map<string, CommandResolvable>,
    applicationId: string,
    port: number
  );
  protected constructor(
    client: WebsocketShard,
    rest: RestClient,
    commands: Map<string, CommandResolvable>,
    applicationId: string
  );
  protected constructor(
    client: WebsocketShard | InteractionServer,
    rest: RestClient,
    commands: Map<string, CommandResolvable>,
    applicationId: string,
    port?: number
  ) {
    this.#client = client;
    this.#rest = rest;
    this.commands = commands;
    this.#applicationId = applicationId;
    this.#port = port;

    this.hooks = new Map();

    if (port) {
      this.#handleInteractionServer(this.#client as InteractionServer);
    } else {
      this.#handleWebsocketShard(this.#client as WebsocketShard);
    }
  }

  addHook(id: string, hook: InteractionHook) {
    const { "discord.command": command, "statsify.user.tier": tier } = getRequestAttributes();
    this.hooks.set(id, { hook, command, tier, userId: Sentry.getIsolationScope().getUser()?.id });
  }

  removeHook(id: string) {
    this.hooks.delete(id);
  }

  listen() {
    if (this.#port !== undefined) {
      this.logger.info(`Listening with InteractionServer on port ${this.#port}`);
      return (this.#client as InteractionServer).listen(this.#port as number);
    }

    this.logger.info("Connecting to gateway with WebsocketShard");
    return (this.#client as WebsocketShard).connect();
  }

  protected getCommandAndData(
    command: CommandResolvable,
    data: any,
    name = command.name
  ): [command: CommandResolvable, data: any, name: string] {
    if (!data.options || data.options.length === 0) return [command, data, name];

    const firstOption = data.options[0];

    const hasSubCommandGroup = firstOption.type === ApplicationCommandOptionType.SubcommandGroup;
    const findCommand = () => command.options?.find((opt) => opt.name === firstOption.name);

    if (hasSubCommandGroup) {
      const group = findCommand();
      if (!group) return [command, data, name];
      return this.getCommandAndData(group, firstOption, `${name} ${group.name}`);
    }

    const hasSubCommand = firstOption.type === ApplicationCommandOptionType.Subcommand;

    if (hasSubCommand) {
      const subcommand = findCommand();
      if (!subcommand) return [command, data, name];
      return [subcommand, firstOption, `${name} ${subcommand.name}`];
    }

    return [command, data, name];
  }

  protected setCommandOptionsContext(
    command: CommandResolvable,
    options: APIApplicationCommandInteractionDataBasicOption[] = []
  ) {
    const freeText = command.args
      .filter((arg) => arg instanceof TextArgument)
      .map((arg) => arg.name);

    Sentry.setContext(
      "options",
      Object.fromEntries(
        options
          .filter(({ name }) => !freeText.includes(name))
          .map(({ name, value }) => [name, value])
      )
    );
  }

  protected async executeCommand({
    commandName,
    command,
    context,
    preconditions = [],
    message,
  }: ExecuteCommandOptions) {
    setRequestAttributes({ "discord.command": commandName });

    const span = Sentry.getActiveSpan();
    if (span) Sentry.updateSpanName(Sentry.getRootSpan(span), commandName);

    try {
      for (const precondition of preconditions) {
        precondition();
      }

      const response = await command.execute(context);

      if (typeof response !== "object") return;

      const tip = response instanceof ErrorMessage || response?.ephemeral ? undefined : message;

      return context.reply({
        ...tip,
        ...response,
        content: response?.content ?? tip?.content,
      });
    } catch (err) {
      if (!(err instanceof Message)) throw err;

      setDefaultOutcome("message");
      return context.reply(err);
    }
  }

  protected tierPrecondition(command: CommandResolvable, user: User | null) {
    if (!command.tier) return;
    if (!user) throw new ErrorMessage("errors.missingSelfVerification");

    if ((user.tier ?? UserTier.NONE) < command.tier) {
      const tierName = User.getTierName(command.tier).toLowerCase();
      let color = 0xb5b5b5;

      const thumbnail: InteractionAttachment = {
        name: "logo.png",
        data: readFileSync(getLogoPath(User.tierToLogo(command.tier), 52)),
        type: "image/png",
      };

      switch (command.tier) {
        case UserTier.IRON:
          color = 0xb5b5b5;
          break;

        case UserTier.GOLD:
          color = 0xe7aa13;
          break;

        case UserTier.DIAMOND:
          color = 0x1abaa7;
          break;

        case UserTier.EMERALD:
          color = 0x009b24;
          break;

        case UserTier.NETHERITE:
          color = 0x565456;
          break;

        case UserTier.STAFF:
          color = 0x7a58c3;
          break;

        case UserTier.CORE:
          color = 0xd22140;
          break;
      }

      const hasPreview = Boolean(command.preview);

      const tierError = new ErrorMessage(
        (t) => t(`errors.${tierName}Only.title`),
        (t) => t(`errors.${tierName}Only.${hasPreview ? "preview" : "description"}`),
        { color, thumbnail }
      );

      if (hasPreview) {
        const preview = {
          name: "preview.png",
          data: readFileSync(getAssetPath(`previews/${command.preview}`)),
          type: "image/png",
        };

        tierError.files?.push(preview);
        tierError.embeds?.[0]?.image(`attachment://${preview.name}`);
      }

      throw tierError;
    }
  }

  protected onMessageComponent(interaction: Interaction): InteractionHandling {
    const entry = this.hooks.get(interaction.getCustomId());
    setRequestAttributes({
      "discord.command": entry?.command,
      "statsify.user.tier": entry?.userId === interaction.getUserId() ? entry.tier : undefined,
    });

    if (!entry) {
      setRequestAttributes({
        "statsify.outcome": "message",
        "statsify.message.reason": "component.expired",
      });
    }

    const reply =
      entry &&
      Sentry.startSpan(
        {
          op: "component",
          name: [interaction.isModalInteraction() ? "modal" : "component", entry.command]
            .filter(Boolean)
            .join(" "),
        },
        () => entry.hook(interaction)
      );

    if (reply && !(reply instanceof Promise)) return [reply];

    const work = reply?.catch((err) => {
      if (!(err instanceof Message)) throw err;
      setDefaultOutcome("message");
    });

    return [{ type: InteractionResponseType.DeferredMessageUpdate }, work];
  }

  protected onModal(interaction: Interaction): InteractionHandling {
    // Currently the message component handler is the same implementation as the modal handler
    return this.onMessageComponent(interaction);
  }

  protected async onAutocomplete(
    interaction: Interaction
  ): Promise<InteractionServer.InteractionReply> {
    const defaultResponse = {
      type: InteractionResponseType.ApplicationCommandAutocompleteResult,
      data: { choices: [] },
    };

    let data = interaction.getData();

    let command = this.commands.get(data.name);

    if (!command) return defaultResponse;

    let commandName: string;
    [command, data, commandName] = this.getCommandAndData(command, data);
    setRequestAttributes({ "discord.command": commandName });

    const focusedOption = data.options.find((opt: any) => opt.focused);
    if (!focusedOption) return defaultResponse;

    const autocompleteArg = command.args.find((opt) => opt.name === focusedOption.name);
    if (!autocompleteArg) return defaultResponse;

    const context = new CommandContext(this, interaction, data);
    const response = await autocompleteArg.autocompleteHandler?.(context);

    return {
      type: InteractionResponseType.ApplicationCommandAutocompleteResult,
      data: { choices: response },
    };
  }

  #handleInteraction(interaction: Interaction): InteractionHandling {
    if (interaction.isCommandInteraction()) {
      setRequestAttributes({ "discord.interaction.type": "command" });

      const work = Sentry.startSpan({ op: "command", name: interaction.getData().name }, () =>
        this.onCommand(interaction)
      );

      return [{ type: InteractionResponseType.DeferredChannelMessageWithSource }, work];
    }

    if (interaction.isAutocompleteInteraction()) {
      setRequestAttributes({ "discord.interaction.type": "autocomplete" });

      return [
        Sentry.startSpan({ op: "autocomplete", name: interaction.getData().name }, () =>
          this.onAutocomplete(interaction)
        ),
      ];
    }

    if (interaction.isMessageComponentInteraction()) {
      setRequestAttributes({ "discord.interaction.type": "component" });
      return this.onMessageComponent(interaction);
    }

    if (interaction.isModalInteraction()) {
      setRequestAttributes({ "discord.interaction.type": "modal" });
      return this.onModal(interaction);
    }

    setRequestAttributes({ "discord.interaction.type": "ping" });
    return [{ type: InteractionResponseType.Pong }];
  }

  #onInteraction(interaction: Interaction) {
    return withRequestEvent(
      async () => {
        const start = performance.now();

        Sentry.setUser({ id: interaction.getUserId() });

        setRequestAttributes({
          "discord.guild.id": interaction.getGuildId(),
          "discord.locale": interaction.getLocale(),
          "statsify.locale": interaction.getLocale(),
        });

        const [response, work] = this.#handleInteraction(interaction);

        const acknowledged = (async () => {
          await interaction.reply(await response);
          setRequestAttributes({
            "discord.interaction.ack_ms": Math.round(performance.now() - start),
          });
        })();

        for (const result of await Promise.allSettled([acknowledged, work])) {
          if (result.status === "rejected") recordError(result.reason);
        }
      },
      ({ "discord.interaction.type": type, "discord.command": command }) =>
        [type, command].filter(Boolean).join(" ")
    );
  }

  #handleInteractionServer(client: InteractionServer) {
    client.on("error", (err) => {
      this.logger.error(err);
    });

    client.on("interaction", async (event) => {
      const interaction = new Interaction(
        this.#rest,
        event.interaction,
        this.#applicationId,
        (response) => event.reply(response)
      );

      try {
        await this.#onInteraction(interaction);
      } finally {
        if (!event.response.writableEnded) {
          event.response.statusCode = 500;
          event.response.end();
        }
      }
    });
  }

  #handleWebsocketShard(client: WebsocketShard) {
    client.on("ready", (event) => {
      if (event.type === "resume") return;
      const data = event.data as WebsocketShard.ShardReady;
      const user = data.user as APIUser;

      this.logger.info(`Connected to gateway with WebsocketShard on ${user.username}`);
    });

    client.on("event", async (event) => {
      if (event.t !== GatewayDispatchEvents.InteractionCreate) return;

      const interaction = new Interaction(
        this.#rest,
        event.d as InteractionServer.InteractionData,
        this.#applicationId
      );

      return this.#onInteraction(interaction);
    });
  }

  protected abstract onCommand(interaction: Interaction): Promise<void> | void;
}
