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
import { RestClient, WebsocketShard } from "tiny-discord";
import { config } from "@statsify/util";

const applicationId = await config("supportBot.applicationId");
const apiClientRoute = await config("apiClient.route");
const apiClientKey = await config("apiClient.key");

export class CommandListener extends AbstractCommandListener {
  private readonly apiService: ApiService;
  private static instance: CommandListener;

  private constructor(
    client: WebsocketShard,
    rest: RestClient,
    commands: Map<string, CommandResolvable>
  ) {
    super(client, rest, commands, applicationId);

    this.apiService = new ApiService(apiClientRoute, apiClientKey);
  }

  public addCommand(command: CommandResolvable) {
    this.commands.set(command.name, command);
  }

  public removeCommand(name: string) {
    this.commands.delete(name);
  }

  public hasCommand(name: string) {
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

    const user = await this.apiService.getUser(id).catch(() => null);

    const context = new CommandContext(this, interaction, data);
    context.setUser(user);

    const preconditions = [this.tierPrecondition.bind(this, command, user)];

    return this.executeCommand({ commandName, command, context, preconditions });
  }

  protected getUser(id: string) {
    return this.apiService.getUser(id);
  }

  public static create(
    client: WebsocketShard,
    rest: RestClient,
    commands: Map<string, CommandResolvable>
  ) {
    this.instance = new CommandListener(client, rest, commands);
    return this.instance;
  }

  public static getInstance() {
    if (!this.instance) throw new Error("CommandListener has not been initialized");
    return this.instance;
  }
}
