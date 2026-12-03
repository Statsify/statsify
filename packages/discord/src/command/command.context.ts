/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type APIApplicationCommandInteractionDataBasicOption,
  ApplicationCommandOptionType,
} from "discord-api-types/v10";
import { CacheLevel } from "@statsify/api-client";
import { User } from "@statsify/schemas";
import type { AbstractCommandListener } from "./abstract-command.listener.js";
import type { IMessage, LocalizeFunction, Message } from "#messages";
import type { Interaction } from "#interaction";

export class CommandContext {
  #user: User | null = null;

  readonly #listener: AbstractCommandListener;
  readonly #interaction: Interaction;
  readonly #data: any;

  constructor(
    listener: AbstractCommandListener,
    interaction: Interaction,
    data: any
  ) {
    this.#listener = listener;
    this.#interaction = interaction;
    this.#data = data;
  }

  getListener() {
    return this.#listener;
  }

  getUser() {
    return this.#user;
  }

  public getCommandName(): string {
    return this.#data.name;
  }

  // A button re-runs its command, so a click reads the stats it just cached
  public getCacheLevel() {
    return this.interaction.isCommandInteraction() ? undefined : CacheLevel.CACHE_ONLY;
  }

  setUser(user: User | null) {
    this.#user = user;
    if (user?.locale) this.#interaction.setLocale(user?.locale);
  }

  option<T>(name: string, defaultValue?: T): T {
    const data = (
      this.#data.options as APIApplicationCommandInteractionDataBasicOption[]
    )?.find((o) => o.name === name);

    if (!data) {
      return defaultValue ?? (null as T);
    }

    if (data.type === ApplicationCommandOptionType.Attachment) {
      return this.getInteraction().getData().resolved.attachments[data.value];
    }

    return data.value as unknown as T;
  }

  t(): LocalizeFunction {
    return this.#interaction.t();
  }

  reply(data: Message | IMessage) {
    return this.#interaction.editReply(data);
  }

  getInteraction() {
    return this.#interaction;
  }
}
