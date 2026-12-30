/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { APIApplicationCommand } from "discord-api-types/v10";
import { RestClient } from "tiny-discord";
import { Service } from "typedi";
import { parseDiscordResponse } from "#util/parse-discord-error";
import { readFile, writeFile } from "node:fs/promises";
import type { CommandResolvable } from "./command.resolvable.js";
import { rootLogger } from "../logger.js";

@Service()
export class CommandPoster {
  readonly #logger = rootLogger.child({ context: "CommandPoster" });

  readonly #rest: RestClient;

  constructor(rest: RestClient) {
    this.#rest = rest;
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
    const response = await this.#rest.delete(
      `/applications/${applicationId}/${this.#getGuildRoute(guildId)}/commands/${id}`
    );

    parseDiscordResponse(response);
  }

  async #postAll(
    commands: Map<string, CommandResolvable>,
    applicationId: string,
    guildId?: string
  ): Promise<APIApplicationCommand[] | null> {
    const commandsToPost = [...commands.values()];

    if (!(await this.#shouldPost(commands, guildId))) {
      this.#logger.info("No changes to commands, skipping");
      return null;
    }

    const response = await this.#rest.put(
      `/applications/${applicationId}/${this.#getGuildRoute(guildId)}/commands`,
      commandsToPost
    );

    let cmds: APIApplicationCommand[];

    try {
      cmds = parseDiscordResponse<APIApplicationCommand[]>(response);
      // A response could return a non-JSON error, like a 502 page
      if (!cmds) throw new Error(`Discord responded with ${response.status}`);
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

    this.#logger.info(`Successfully posted ${commandsToPost.length} commands`);
    return cmds;
  }

  async #postSingle(
    command: CommandResolvable,
    applicationId: string,
    guildId?: string
  ): Promise<APIApplicationCommand> {
    const response = await this.#rest.post(
      `/applications/${applicationId}/${this.#getGuildRoute(guildId)}/commands/`,
      command.toJSON()
    );

    return parseDiscordResponse(response);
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

  #getGuildRoute(guildId?: string) {
    return guildId ? `guilds/${guildId}` : "";
  }
}
