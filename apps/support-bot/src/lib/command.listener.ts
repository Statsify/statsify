/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  AbstractCommandListener,
  CommandContext,
  CommandResolvable,
  ErrorMessage,
  Interaction,
} from "@statsify/discord";
import { ApiService } from "@statsify/api-client";
import { type User, UserTier } from "@statsify/schemas";
import { RestClient, WebsocketShard } from "tiny-discord";
import { config } from "@statsify/config";

const applicationId = await config("supportBot.applicationId");
const apiClientRoute = await config("apiClient.route");
const apiClientKey = await config("apiClient.key");

export class CommandListener extends AbstractCommandListener {
  readonly #apiService: ApiService;
  static #instance: CommandListener;

  private constructor(
    client: WebsocketShard,
    rest: RestClient,
    commands: Map<string, CommandResolvable>
  ) {
    super(client, rest, commands, applicationId);

    this.#apiService = new ApiService(apiClientRoute, apiClientKey);
  }

  addCommand(command: CommandResolvable) {
    this.commands.set(command.name, command);
  }

  removeCommand(name: string) {
    this.commands.delete(name);
  }

  hasCommand(name: string) {
    return this.commands.has(name);
  }

  protected async onCommand(interaction: Interaction): Promise<void> {
    const parentData = interaction.getData();

    if (interaction.getGuildId() !== (await config("supportBot.guild"))) return;

    const parentCommand = this.commands.get(parentData.name)!;
    if (!parentCommand) return;

    const id = interaction.getUserId();

    const [command, data, commandName] = this.getCommandAndData(parentCommand, parentData);

    const context = new CommandContext(this, interaction, data);

    let user: User | null = null;

    try {
      user = await this.#apiService.getUser(id);
      context.setUser(user);
    } catch (error) {
      this.logger.error(error);
      if (command.tier !== UserTier.NONE) return context.reply(new ErrorMessage("errors.unknown"));
    }

    const preconditions = [this.tierPrecondition.bind(this, command, user)];

    return this.executeCommand({ commandName, command, context, preconditions });
  }

  static create(
    client: WebsocketShard,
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
