/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  AbstractCommandListener,
  ApiService,
  CommandContext,
  CommandResolvable,
  ErrorMessage,
  IMessage,
  Interaction,
} from "@statsify/discord";
import { Container } from "typedi";
import {
  type RequestOutcome,
  STATUS_COLORS,
  captureRecoveredError,
  getRequestAttributes,
} from "@statsify/logger";
import { User } from "@statsify/schemas";
import { analytics } from "@statsify/analytics";
import { formatTime } from "@statsify/util";
import { config } from "@statsify/config";
import { getAssetPath } from "@statsify/assets";
import { readFileSync } from "node:fs";
import { tips } from "../tips.js";
import type { InteractionServer, RestClient, WebsocketShard } from "tiny-discord";

const isDevelopment = (await config("environment")) === "dev";
const applicationId = await config("discordBot.applicationId");
const port = await config("discordBot.port", { required: false });

export class CommandListener extends AbstractCommandListener {
  #cooldowns: Map<string, Map<string, number>>;
  readonly #apiService: ApiService;
  static #instance: CommandListener;

  private constructor(
    client: WebsocketShard | InteractionServer,
    rest: RestClient,
    commands: Map<string, CommandResolvable>
  ) {
    super(client as InteractionServer, rest, commands, applicationId, port!);

    this.#apiService = Container.get(ApiService);
    this.#cooldowns = new Map();
  }

  protected async onCommand(interaction: Interaction): Promise<void> {
    const parentData = interaction.getData();
    const parentCommand = this.commands.get(parentData.name)!;

    if (!parentCommand) return;

    const start = performance.now();
    const id = interaction.getUserId();

    const [command, data, commandName] = this.getCommandAndData(parentCommand, parentData);

    this.setCommandOptionsContext(command, data.options);

    const context = new CommandContext(this, interaction, data);
    let user: User | null = null;
    let verified: boolean | undefined;

    try {
      user = await this.#apiService.getUser(id);
      context.setUser(user);
      verified = Boolean(user?.uuid);
    } catch (error) {
      captureRecoveredError(error);
    }

    const preconditions = [
      this.tierPrecondition.bind(this, command, user),
      this.#cooldownPrecondition.bind(this, parentCommand, user, id),
    ];

    this.#apiService.incrementCommand(commandName);

    let outcome: RequestOutcome = "error";

    try {
      await this.executeCommand({
        commandName,
        command,
        context,
        preconditions,
        message: this.#getTipResponse(commandName, user),
      });

      outcome = getRequestAttributes()["statsify.outcome"] ?? "success";
    } finally {
      const attributes = getRequestAttributes();

      analytics?.capture({
        event: "command finished",
        serverId: interaction.getGuildId(),
        properties: {
          command: commandName,
          outcome,
          duration_ms: Math.round(performance.now() - start),
          locale: interaction.getLocale(),
          discord_locale: attributes["discord.locale"],
          message_reason: attributes["statsify.message.reason"],
          tier: attributes["statsify.user.tier"],
          tip: attributes["statsify.tip"],
          verified,
        },
      });
    }
  }

  #cooldownPrecondition(command: CommandResolvable, user: User | null, userId: string) {
    if (isDevelopment) return true;

    const cooldownForCommand = this.#cooldowns.get(command.name);

    let reduction = 1;

    if (User.isDiamond(user)) reduction = 0;
    else if (User.isGold(user)) reduction = 0.25;
    else if (User.isIron(user)) reduction = 0.5;
    else if (user?.serverMember) reduction = 0.8;
    else if (user?.uuid) reduction = 0.9;

    const now = Date.now();
    const newCooldown = now + command.cooldown * 1000 * reduction;

    if (!cooldownForCommand) {
      const cooldownForCommand = new Map([[userId, newCooldown]]);
      this.#cooldowns.set(command.name, cooldownForCommand);

      return;
    }

    const cooldown = cooldownForCommand.get(userId);

    if (!cooldown) {
      cooldownForCommand.set(userId, newCooldown);
      return;
    }

    if (now >= cooldown) {
      cooldownForCommand.set(userId, newCooldown);
      return;
    }

    const clock = readFileSync(getAssetPath("cooldown.gif"));

    throw new ErrorMessage(
      (t) => t("cooldown.title"),
      (t) =>
        t("cooldown.description", {
          time: formatTime(cooldown - now),
          command: command.name,
        }),
      { color: STATUS_COLORS.warn, thumbnail: { name: "cooldown.gif", data: clock } }
    );
  }

  #getTipResponse(commandName: string, user: User | null): IMessage | undefined {
    const TIP_CHANCE = 0.2;

    if (User.isIron(user) || Math.random() > TIP_CHANCE) return undefined;

    // commandName is the full path, e.g. "session bedwars"
    const [rootName] = commandName.split(" ");

    const useableTips = tips.filter(
      (t) => !t.disabled?.includes(rootName) && !t.uneligible?.(user)
    );

    if (useableTips.length === 0) return undefined;

    const tip = useableTips[Math.floor(Math.random() * useableTips.length)];
    return tip.message;
  }

  static create(
    client: WebsocketShard | InteractionServer,
    rest: RestClient,
    commands: Map<string, CommandResolvable>
  ) {
    CommandListener.#instance = new CommandListener(client, rest, commands);
    return CommandListener.#instance;
  }

  static getInstance() {
    if (!CommandListener.#instance) throw new Error("CommandListener has not been initialized");
    return CommandListener.#instance;
  }
}
