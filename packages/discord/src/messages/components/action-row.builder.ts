/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { APIActionRowComponent, ComponentType } from "discord-api-types/v10";
import { LocalizeFunction } from "../localize.js";
import type { ButtonBuilder } from "./button.builder.js";
import type { OverflowMenuBuilder } from "./overflow-menu.builder.js";
import type { SelectMenuBuilder } from "./select-menu.builder.js";
import type { TextInputBuilder } from "./text-input.builder.js";

export type ActionRowComponent =
  | ButtonBuilder
  | OverflowMenuBuilder
  | SelectMenuBuilder
  | TextInputBuilder;

export class ActionRowBuilder {
  #components: ActionRowComponent[];

  constructor(components: ActionRowComponent[] = []) {
    this.#components = components;
  }

  component(component: ActionRowComponent): this {
    this.#components.push(component);
    return this;
  }

  build(locale: LocalizeFunction): APIActionRowComponent<any> {
    return {
      type: ComponentType.ActionRow,
      components: this.#components.map((c) => c.build(locale)),
    };
  }
}
