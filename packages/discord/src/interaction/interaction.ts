/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type APIGuildMember,
  type APIUser,
  ComponentType,
  InteractionType,
  RESTJSONErrorCodes,
} from "discord-api-types/v10";
import { DiscordAPIError, parseDiscordResponse } from "#util/parse-discord-error";
import { type IMessage, Message, getLocalizeFunction } from "#messages";
import { setDefaultOutcome, setRequestAttributes } from "@statsify/logger";
import type { InteractionServer, RestClient } from "tiny-discord";

const DELETED_REPLY_ERROR_CODES: number[] = [
  RESTJSONErrorCodes.UnknownMessage,
  RESTJSONErrorCodes.UnknownWebhook,
];

export type InteractionResponder = (
  response: InteractionServer.InteractionReply
) => Promise<unknown>;

export class Interaction {
  #locale: string | null = null;
  readonly #acknowledged = Promise.withResolvers<void>();

  readonly #rest: RestClient;
  readonly #data: InteractionServer.InteractionData;
  readonly #applicationId: string;
  readonly #respond?: InteractionResponder;

  constructor(
    rest: RestClient,
    data: InteractionServer.InteractionData,
    applicationId: string,
    respond?: InteractionResponder
  ) {
    this.#rest = rest;
    this.#data = data;
    this.#applicationId = applicationId;
    this.#respond = respond;
  }

  isGuildInteraction() {
    return this.#data.guild_id !== null;
  }

  getType(): InteractionType {
    return this.#data.type;
  }

  isCommandInteraction() {
    return this.#data.type === InteractionType.ApplicationCommand;
  }

  isAutocompleteInteraction() {
    return this.#data.type === InteractionType.ApplicationCommandAutocomplete;
  }

  isMessageComponentInteraction() {
    return this.#data.type === InteractionType.MessageComponent;
  }

  isButtonInteraction() {
    return (
      this.isMessageComponentInteraction() && this.getData().component_type === ComponentType.Button
    );
  }

  isSelectMenuInteraction() {
    return (
      this.isMessageComponentInteraction() &&
      this.getData().component_type === ComponentType.SelectMenu
    );
  }

  isModalInteraction() {
    return this.#data.type === InteractionType.ModalSubmit;
  }

  isPingInteraction() {
    return this.#data.type === InteractionType.Ping;
  }

  getData(): any {
    return this.#data.data;
  }

  getChannelId() {
    return this.#data.channel_id;
  }

  getGuildId() {
    return this.#data.guild_id;
  }

  getUserId() {
    return this.getUser().id;
  }

  getUser() {
    return (this.#data.user as APIUser) ?? (this.#data.member as APIGuildMember).user;
  }

  getLocale() {
    return this.#locale ?? this.#data.locale ?? "en-US";
  }

  setLocale(locale: string | null) {
    this.#locale = locale;
    setRequestAttributes({ "statsify.locale": this.getLocale() });
  }

  t() {
    return getLocalizeFunction(this.getLocale());
  }

  getCustomId(): string {
    return this.getData().custom_id;
  }

  async reply(data: InteractionServer.InteractionReply) {
    try {
      if (this.#respond !== undefined) {
        await this.#respond(data);
      } else {
        await this.#send({
          method: "post",
          path: `/interactions/${this.#data.id}/${this.#data.token}/callback`,
          body: data,
        });
      }
    } finally {
      this.#acknowledged.resolve();
    }
  }

  async editReply(data: Message | IMessage) {
    try {
      await this.#request({
        method: "patch",
        path: `/webhooks/${this.#applicationId}/${this.#data.token}/messages/@original`,
        body: this.convertToApiData(data),
      });
    } catch (error) {
      // Users can delete the reply before the bot edits it on its own
      if (!(error instanceof DiscordAPIError && DELETED_REPLY_ERROR_CODES.includes(error.code))) {
        throw error;
      }
    }
  }

  async deleteReply() {
    await this.#request({
      method: "delete",
      path: `/webhooks/${this.#applicationId}/${this.#data.token}/messages/@original`,
    });
  }

  async sendFollowup(data: Message | IMessage) {
    await this.#request({
      method: "post",
      path: `/webhooks/${this.#applicationId}/${this.#data.token}`,
      body: this.convertToApiData(data),
    });
  }

  async editFollowup(messageId: string, data: Message | IMessage) {
    await this.#request({
      method: "patch",
      path: `/webhooks/${this.#applicationId}/${this.#data.token}/messages/${messageId}`,
      body: this.convertToApiData(data),
    });
  }

  async deleteFollowup(messageId: string) {
    await this.#request({
      method: "delete",
      path: `/webhooks/${this.#applicationId}/${this.#data.token}/messages/${messageId}`,
    });
  }

  convertToApiData(m: Message | IMessage) {
    const message = m instanceof Message ? m : new Message(m);

    if (message.reason) {
      setDefaultOutcome("message");
      setRequestAttributes({ "statsify.message.reason": message.reason });
    }

    return message.toAPI(getLocalizeFunction(this.getLocale()));
  }

  async #request(options: RestClient.RequestOptions) {
    // Webhook edits and followups fail if they reach Discord before the initial reply like a defer
    await this.#acknowledged.promise;
    return this.#send(options);
  }

  async #send(options: RestClient.RequestOptions) {
    const response = await this.#rest.request(options);
    return parseDiscordResponse(response);
  }
}
