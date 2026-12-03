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
import type {
  InteractionServer,
  RestClient,
} from "tiny-discord";

const DELETED_REPLY_ERROR_CODES: number[] = [
  RESTJSONErrorCodes.UnknownMessage,
  RESTJSONErrorCodes.UnknownWebhook,
];

export type InteractionResponder = (
  response: InteractionServer.InteractionReply
) => Promise<unknown>;

export class Interaction {
  private locale: string | null = null;
  private readonly acknowledged = Promise.withResolvers<void>();

  public constructor(
    private readonly rest: RestClient,
    private readonly data: InteractionServer.InteractionData,
    private readonly applicationId: string,
    private readonly respond?: InteractionResponder
  ) {}

  public isGuildInteraction() {
    return this.data.guild_id !== null;
  }

  public isCommandInteraction() {
    return this.data.type === InteractionType.ApplicationCommand;
  }

  public isAutocompleteInteraction() {
    return this.data.type === InteractionType.ApplicationCommandAutocomplete;
  }

  public isMessageComponentInteraction() {
    return this.data.type === InteractionType.MessageComponent;
  }

  public isButtonInteraction() {
    return (
      this.isMessageComponentInteraction() &&
      this.getData().component_type === ComponentType.Button
    );
  }

  public isSelectMenuInteraction() {
    return (
      this.isMessageComponentInteraction() &&
      this.getData().component_type === ComponentType.SelectMenu
    );
  }

  public isModalInteraction() {
    return this.data.type === InteractionType.ModalSubmit;
  }

  public isPingInteraction() {
    return this.data.type === InteractionType.Ping;
  }

  public getData(): any {
    return this.data.data;
  }

  public getChannelId() {
    return this.data.channel_id;
  }

  public getGuildId() {
    return this.data.guild_id;
  }

  public getUserId() {
    return this.getUser().id;
  }

  public getUser() {
    return (this.data.user as APIUser) ?? (this.data.member as APIGuildMember).user;
  }

  public getLocale() {
    return this.locale ?? this.data.locale ?? "en-US";
  }

  public setLocale(locale: string | null) {
    this.locale = locale;
  }

  public t() {
    return getLocalizeFunction(this.getLocale());
  }

  public getCustomId(): string {
    return this.getData().custom_id;
  }

  public getMessageId() {
    return this.data.message?.id;
  }

  public async reply(data: InteractionServer.InteractionReply) {
    try {
      if (this.respond !== undefined) {
        await this.respond(data);
      } else {
        await this.send({
          method: "post",
          path: `/interactions/${this.data.id}/${this.data.token}/callback`,
          body: data,
        });
      }
    } finally {
      this.acknowledged.resolve();
    }
  }

  public async editReply(data: Message | IMessage) {
    try {
      await this.request({
        method: "patch",
        path: `/webhooks/${this.applicationId}/${this.data.token}/messages/@original`,
        body: this.convertToApiData(data),
      });
    } catch (error) {
      // Users can delete the reply before the bot edits it on its own
      if (!(error instanceof DiscordAPIError && DELETED_REPLY_ERROR_CODES.includes(error.code))) {
        throw error;
      }
    }
  }

  public async deleteReply() {
    await this.request({
      method: "delete",
      path: `/webhooks/${this.applicationId}/${this.data.token}/messages/@original`,
    });
  }

  public async sendFollowup(data: Message | IMessage) {
    await this.request({
      method: "post",
      path: `/webhooks/${this.applicationId}/${this.data.token}`,
      body: this.convertToApiData(data),
    });
  }

  public async editFollowup(messageId: string, data: Message | IMessage) {
    await this.request({
      method: "patch",
      path: `/webhooks/${this.applicationId}/${this.data.token}/messages/${messageId}`,
      body: this.convertToApiData(data),
    });
  }

  public async deleteFollowup(messageId: string) {
    await this.request({
      method: "delete",
      path: `/webhooks/${this.applicationId}/${this.data.token}/messages/${messageId}`,
    });
  }

  public convertToApiData(m: Message | IMessage) {
    const message = m instanceof Message ? m : new Message(m);
    return message.toAPI(getLocalizeFunction(this.getLocale()));
  }

  private async request(options: RestClient.RequestOptions) {
    // Webhook edits and followups fail if they reach Discord before the initial reply like a defer
    await this.acknowledged.promise;
    return this.send(options);
  }

  private async send(options: RestClient.RequestOptions) {
    const response = await this.rest.request(options);
    return parseDiscordResponse(response);
  }
}
