/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { APIModalInteractionResponseCallbackData } from "discord-api-types/v10";
import { ActionRowBuilder } from "./action-row.builder.js";
import { LocalizationString, LocalizeFunction, translateField } from "../localize.js";
import { randomUUID } from "node:crypto";
import type { LabelBuilder } from "./label.builder.js";

type ModalComponent = ActionRowBuilder | LabelBuilder;

export class ModalBuilder {
  #custom_id: string;
  #components: ModalComponent[];
  #title: LocalizationString;

  constructor(components: ModalComponent[] = []) {
    this.#components = components;
    this.customId(randomUUID());
  }

  component(component: ModalComponent): this {
    this.#components.push(component);
    return this;
  }

  customId(customId: string): this {
    this.#custom_id = customId;
    return this;
  }

  title(title: LocalizationString): this {
    this.#title = title;
    return this;
  }

  getCustomId() {
    return this.#custom_id;
  }

  build(locale: LocalizeFunction): APIModalInteractionResponseCallbackData {
    return {
      title: translateField(locale, this.#title),
      custom_id: this.#custom_id,
      components: this.#components.map((component) => component.build(locale)),
    };
  }
}
