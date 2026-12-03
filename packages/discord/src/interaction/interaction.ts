/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type APIGuildMember,
  type APIInteraction,
  type APIInteractionResponse,
  type APIUser,
  ComponentType,
  InteractionType,
  RESTJSONErrorCodes,
  Routes,
} from "discord-api-types/v10";
import { DiscordAPIError, type RawFile } from "@discordjs/rest";
import { type IMessage, Message, getLocalizeFunction } from "#messages";
import type { API } from "@discordjs/core/http-only";

const DELETED_REPLY_ERROR_CODES: DiscordAPIError["code"][] = [
  RESTJSONErrorCodes.UnknownMessage,
  RESTJSONErrorCodes.UnknownWebhook,
];

export type InteractionReply = APIInteractionResponse & { files?: RawFile[] };

export type InteractionResponder = (response: InteractionReply) => Promise<unknown>;

export class Interaction {
  #locale: string | null = null;

  // Webhook edits and followups fail with 10008 or 10015 if they reach Discord before the reply
  readonly #acknowledged = Promise.withResolvers<void>();

  readonly #api: API;
  readonly #data: APIInteraction;
  readonly #applicationId: string;
  readonly #respond?: InteractionResponder;

  constructor(
    api: API,
    data: APIInteraction,
    applicationId: string,
    respond?: InteractionResponder
  ) {
    this.#api = api;
    this.#data = data;
    this.#applicationId = applicationId;
    this.#respond = respond;
  }

  isGuildInteraction() {
    return this.#data.guild_id !== null;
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
      this.isMessageComponentInteraction() &&
      this.getData().component_type === ComponentType.Button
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
    return this.#locale ?? ("locale" in this.#data ? this.#data.locale : undefined) ?? "en-US";
  }

  setLocale(locale: string | null) {
    this.#locale = locale;
  }

  t() {
    return getLocalizeFunction(this.getLocale());
  }

  getCustomId(): string {
    return this.getData().custom_id;
  }

  public async reply(response: InteractionReply) {
    try {
      if (this.#respond) {
        await this.#respond(response);
      } else {
        const { files, ...body } = response;

        await this.#api.rest.post(Routes.interactionCallback(this.#data.id, this.#data.token), {
          auth: false,
          body,
          files,
        });
      }
    } finally {
      this.#acknowledged.resolve();
    }
  }

  async editReply(data: Message | IMessage) {
    await this.#acknowledged.promise;

    try {
      await this.#api.interactions.editReply(
        this.#applicationId,
        this.#data.token,
        this.convertToEditData(data)
      );
    } catch (error) {
      // Users can delete the reply before the bot edits it on its own
      if (!(error instanceof DiscordAPIError && DELETED_REPLY_ERROR_CODES.includes(error.code))) {
        throw error;
      }
    }
  }

  async deleteReply() {
    await this.#acknowledged.promise;
    await this.#api.interactions.deleteReply(this.#applicationId, this.#data.token);
  }

  async sendFollowup(data: Message | IMessage) {
    await this.#acknowledged.promise;
    await this.#api.interactions.followUp(
      this.#applicationId,
      this.#data.token,
      this.convertToApiData(data)
    );
  }

  async editFollowup(messageId: string, data: Message | IMessage) {
    await this.#acknowledged.promise;
    await this.#api.interactions.editReply(
      this.#applicationId,
      this.#data.token,
      this.convertToEditData(data),
      messageId
    );
  }

  async deleteFollowup(messageId: string) {
    await this.#acknowledged.promise;
    await this.#api.interactions.deleteReply(this.#applicationId, this.#data.token, messageId);
  }

  convertToApiData(m: Message | IMessage) {
    const message = m instanceof Message ? m : new Message(m);
    return message.toAPI(getLocalizeFunction(this.getLocale()));
  }

  // An edit's flags only accept SUPPRESS_EMBEDS and IS_COMPONENTS_V2
  private convertToEditData(data: Message | IMessage) {
    return this.convertToApiData({ ...data, ephemeral: undefined });
  }
}
