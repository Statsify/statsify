/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { API } from "@discordjs/core/http-only";
import { type APIApplicationCommand, Routes } from "discord-api-types/v10";
import { Logger } from "@statsify/logger";
import { Service } from "typedi";
import { readFile, writeFile } from "node:fs/promises";
import type { CommandResolvable } from "./command.resolvable.js";

@Service()
export class CommandPoster {
  readonly #logger = new Logger("CommandPoster");

  readonly #api: API;

  constructor(api: API) {
    this.#api = api;
  }

  async post(
    command: CommandResolvable,
    applicationId: string,
    guildId?: string
  ): Promise<APIApplicationCommand>;
  async post(
    commands: Map<string, CommandResolvable>,
    applicationId: string,
    guildId?: string
  ): Promise<APIApplicationCommand[] | null>;
  async post(
    commands: CommandResolvable | Map<string, CommandResolvable>,
    applicationId: string,
    guildId?: string
  ): Promise<APIApplicationCommand | APIApplicationCommand[] | null> {
    if (commands instanceof Map) return this.#postAll(commands, applicationId, guildId);
    return this.#postSingle(commands, applicationId, guildId);
  }

  async delete(id: string, applicationId: string, guildId?: string) {
    await this.#api.rest.delete(
      guildId
        ? Routes.applicationGuildCommand(applicationId, guildId, id)
        : Routes.applicationCommand(applicationId, id)
    );
  }

  async #postAll(
    commands: Map<string, CommandResolvable>,
    applicationId: string,
    guildId?: string
  ): Promise<APIApplicationCommand[] | null> {
    const commandsToPost = [...commands.values()];

    if (!(await this.#shouldPost(commands, guildId))) {
      this.#logger.log("No changes to commands, skipping");
      return null;
    }

    let cmds: APIApplicationCommand[];

    try {
      cmds = (await this.#api.rest.put(this.#getCommandsRoute(applicationId, guildId), {
        body: commandsToPost,
      })) as APIApplicationCommand[];
    } catch (err) {
      this.#logger.error("Failed to post commands");
      this.#logger.error(err);
      return null;
    }

    await writeFile(
      "./commands.json",
      JSON.stringify({
        guildId,
        commands: Object.fromEntries(commands),
      })
    );

    this.#logger.log(`Successfully posted ${commandsToPost.length} commands`);
    return cmds;
  }

  async #postSingle(
    command: CommandResolvable,
    applicationId: string,
    guildId?: string
  ): Promise<APIApplicationCommand> {
    return this.#api.rest.post(this.#getCommandsRoute(applicationId, guildId), {
      body: command.toJSON(),
    }) as Promise<APIApplicationCommand>;
  }

  async #shouldPost(commands: Map<string, CommandResolvable>, guildId?: string) {
    const file = await readFile("./commands.json", "utf8").catch(() => null);
    if (!file) return true;

    const parsed = JSON.parse(file);

    if (parsed.guildId !== guildId || Object.keys(parsed.commands).length !== commands.size) {
      return true;
    }

    for (const [key, value] of commands) {
      if (!parsed.commands[key] || !value.equals(parsed.commands[key])) {
        return true;
      }
    }

    return false;
  }

  #getCommandsRoute(applicationId: string, guildId?: string) {
    return guildId
      ? Routes.applicationGuildCommands(applicationId, guildId)
      : Routes.applicationCommands(applicationId);
  }
}
