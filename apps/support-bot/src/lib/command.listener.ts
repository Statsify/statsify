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
  Interaction,
} from "@statsify/discord";
import { ApiService } from "@statsify/api-client";
import type { API } from "@discordjs/core/http-only";
import type { WebSocketManager } from "@discordjs/ws";
import { config } from "@statsify/util";

const applicationId = await config("supportBot.applicationId");
const apiClientRoute = await config("apiClient.route");
const apiClientKey = await config("apiClient.key");

export class CommandListener extends AbstractCommandListener {
  readonly #apiService: ApiService;
  static #instance: CommandListener;

  private constructor(
    client: WebSocketManager,
    api: API,
    commands: Map<string, CommandResolvable>
  ) {
    super(client, api, commands, applicationId);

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

    if (interaction.getGuildId() !== await config("supportBot.guild")) return;

    const parentCommand = this.commands.get(parentData.name)!;
    if (!parentCommand) return;

    const id = interaction.getUserId();

    const [command, data, commandName] = this.getCommandAndData(
      parentCommand,
      parentData
    );

    const user = await this.#apiService.getUser(id).catch(() => null);

    const context = new CommandContext(this, interaction, data);
    context.setUser(user);

    const preconditions = [this.tierPrecondition.bind(this, command, user)];

    return this.executeCommand({ commandName, command, context, preconditions });
  }

  static create(
    client: WebSocketManager,
    api: API,
    commands: Map<string, CommandResolvable>
  ) {
    CommandListener.#instance = new CommandListener(client, api, commands);
    return CommandListener.#instance;
  }

  static getInstance() {
    if (!CommandListener.#instance) throw new Error("CommandListener has not been initialized");
    return CommandListener.#instance;
  }
}
