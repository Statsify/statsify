/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type APIAllowedMentions, type APIAttachment, MessageFlags } from "discord-api-types/v10";
import {
  ActionRowBuilder,
  type ContainerBuilder,
  type ContainerComponent,
  TextDisplayBuilder,
} from "./components/index.js";
import { EmbedBuilder } from "./embed.js";
import { InteractionAttachment, InteractionContent } from "#interaction";
import { LocalizationString, LocalizeFunction, translateField } from "./localize.js";
import type { RemoveMethods } from "@statsify/util";

export type IMessage = RemoveMethods<Message>;

export type MessageComponent = ContainerBuilder | ContainerComponent;

export interface MessageAPIOptions {
  edit?: boolean;
}

export const isComponentsV2 = (
  message: IMessage
): message is IMessage & { components: MessageComponent[] } =>
  message.components?.some((component) => !(component instanceof ActionRowBuilder)) ?? false;

export class Message {
  attachments?: APIAttachment[];
  components?: MessageComponent[];
  content?: LocalizationString;
  embeds?: EmbedBuilder[];
  ephemeral?: boolean;
  files?: InteractionAttachment[];
  mentions?: APIAllowedMentions;
  tts?: boolean;

  constructor(data: IMessage) {
    Object.assign(this, data);
  }

  build(locale: LocalizeFunction): InteractionContent {
    return {
      attachments: this.attachments,
      components: this.components?.map((component) => component.build(locale)),
      content: translateField(locale, this.content),
      embeds: this.embeds?.map((embed) => embed.build(locale)),
      ephemeral: this.ephemeral,
      files: this.files,
      mentions: this.mentions,
      tts: this.tts,
    };
  }

  toAPI(locale: LocalizeFunction, { edit = false }: MessageAPIOptions = {}) {
    const data = this.build(locale);

    const v2 = isComponentsV2(this);

    let flags = 0;
    // An edit's flags only accept SUPPRESS_EMBEDS and IS_COMPONENTS_V2
    if (data.ephemeral && !edit) flags |= MessageFlags.Ephemeral;
    if (v2) flags |= MessageFlags.IsComponentsV2;

    let { content, components } = data;

    // Discord rejects `content` on a components v2 message
    if (v2 && content) {
      components = [new TextDisplayBuilder(content).build(locale), ...(components ?? [])];
      content = undefined;
    }

    // Discord rejects an edit to components v2 that doesn't reset `content` and `embeds`
    const v2Edit = v2 && edit;

    const res = {
      content: v2Edit ? null : content,
      tts: data.tts,
      flags: flags === 0 ? undefined : flags,
      // Unlike embeds, text displays ping what they mention
      allowed_mentions: data.mentions ?? (v2 ? { parse: [] } : undefined),
      embeds: v2Edit ? [] : data.embeds,
      attachments: data.attachments,
      components,
    };

    if (data.files)
      return {
        files: data.files,
        payload_json: res,
      };

    return res;
  }
}
