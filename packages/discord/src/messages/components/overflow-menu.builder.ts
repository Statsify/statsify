/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type APIMenuActionItemComponent,
  type APIOverflowMenuComponent,
  ComponentType,
} from "discord-api-types/v10";
import { type LocalizationString, type LocalizeFunction, translateField } from "../localize.js";
import { randomUUID } from "node:crypto";

export class MenuActionItemBuilder {
  #label: LocalizationString;
  #custom_id = randomUUID();

  constructor(label: LocalizationString) {
    this.#label = label;
  }

  getCustomId() {
    return this.#custom_id;
  }

  build(locale: LocalizeFunction): APIMenuActionItemComponent {
    return {
      type: ComponentType.MenuActionItem,
      label: translateField(locale, this.#label),
      custom_id: this.#custom_id,
    };
  }
}

export class OverflowMenuBuilder {
  #items: MenuActionItemBuilder[];

  constructor(items: MenuActionItemBuilder[]) {
    this.#items = items;
  }

  build(locale: LocalizeFunction): APIOverflowMenuComponent {
    return {
      type: ComponentType.OverflowMenu,
      groups: [{ components: this.#items.map((item) => item.build(locale)) }],
    };
  }
}
