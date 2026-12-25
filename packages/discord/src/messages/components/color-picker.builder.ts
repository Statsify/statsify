/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type APIColorPickerComponent, ComponentType } from "discord-api-types/v10";
import { randomUUID } from "node:crypto";

export class ColorPickerBuilder {
  #custom_id: string;
  #default?: number;
  #required?: boolean;

  constructor() {
    this.customId(randomUUID());
  }

  customId(customId: string): this {
    this.#custom_id = customId;
    return this;
  }

  default(color: number | undefined): this {
    this.#default = color;
    return this;
  }

  required(required: boolean): this {
    this.#required = required;
    return this;
  }

  getCustomId() {
    return this.#custom_id;
  }

  build(): APIColorPickerComponent {
    return {
      custom_id: this.#custom_id,
      type: ComponentType.ColorPicker,
      default: this.#default,
      required: this.#required,
    };
  }
}
