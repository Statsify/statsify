/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  CommandContext,
  CommandMetadata,
  CommandPoster,
  CommandResolvable,
  EmbedBuilder,
  ErrorMessage,
  IMessage,
  UserArgument,
} from "@statsify/discord";
import { CommandListener } from "#lib";
import { Service } from "typedi";
import { STATUS_COLORS } from "@statsify/logger";
import { TagNotFoundError } from "@statsify/contract";
import { client } from "@statsify/api-client";
import { config } from "@statsify/config";
import type { Tag } from "@statsify/schemas";

const TAG_NAME_REGEX = /^[\da-z_-]{1,32}$/;

@Service()
export class TagService {
  readonly #commandPoster: CommandPoster;

  constructor(commandPoster: CommandPoster) {
    this.#commandPoster = commandPoster;
  }

  async fetch() {
    const [error, tags] = await client.tags.list({});

    if (error) throw error;

    const commands = tags.map(this.createCommand);
    return commands;
  }

  async create(name: string, content: string, attachment?: string) {
    this.#validateName(name);

    const tag = { name, content, attachment };

    const command = this.createCommand(tag);

    const listener = CommandListener.getInstance();
    listener.addCommand(command);

    const { id } = await this.#commandPoster.post(
      command,
      await config("supportBot.applicationId"),
      await config("supportBot.guild")
    );

    const [error] = await client.tags.save({
      params: { name },
      body: { id, content, attachment },
    });

    if (error) throw error;

    return command;
  }

  createCommand(tag: Omit<Tag, "id">) {
    const metadata: CommandMetadata = {
      name: tag.name,
      description: `Sends the tag "${tag.name}"`,
      methodName: "run",
      args: [new UserArgument("user", false)],
      cooldown: 0,
    };

    const target = {
      run(context: CommandContext) {
        const user = context.option<string | null>("user");

        const embed = new EmbedBuilder().color(STATUS_COLORS.info).description(tag.content);

        if (tag.attachment) embed.image(tag.attachment);

        const message: IMessage = {
          embeds: [embed],
        };

        if (user) message.content = `<@${user}>`;

        return message;
      },
    };

    return new CommandResolvable(metadata, target);
  }

  async delete(name: string) {
    const listener = CommandListener.getInstance();

    const [error, tag, definedError] = await client.tags.delete({ params: { name } });

    if (definedError?.code === TagNotFoundError.code) throw new ErrorMessage("errors.tagNotFound");
    if (error) throw error;

    listener.removeCommand(tag.name);

    await this.#commandPoster.delete(
      tag.id,
      await config("supportBot.applicationId"),
      await config("supportBot.guild")
    );
  }

  async rename(originalName: string, newName: string) {
    this.#validateName(newName);

    const [error, tag, definedError] = await client.tags.get({ params: { name: originalName } });

    if (definedError?.code === TagNotFoundError.code) throw new ErrorMessage("errors.tagNotFound");
    if (error) throw error;

    await this.delete(originalName);
    await this.create(newName, tag.content, tag.attachment);
  }

  #validateName(name: string) {
    if (!TAG_NAME_REGEX.test(name)) throw new ErrorMessage("errors.invalidTagName");
    if (CommandListener.getInstance().hasCommand(name))
      throw new ErrorMessage("errors.tagNameTaken");
  }
}
