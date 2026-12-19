/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type APILabelComponent, ComponentType } from "discord-api-types/v10";
import { type LocalizationString, type LocalizeFunction, translateField } from "../localize.js";
import type { ColorPickerBuilder } from "./color-picker.builder.js";

export class LabelBuilder {
  #component: ColorPickerBuilder;
  #description?: LocalizationString;
  #label: LocalizationString;

  constructor(component: ColorPickerBuilder) {
    this.#component = component;
  }

  description(description: LocalizationString): this {
    this.#description = description;
    return this;
  }

  label(label: LocalizationString): this {
    this.#label = label;
    return this;
  }

  build(locale: LocalizeFunction): APILabelComponent {
    return {
      type: ComponentType.Label,
      label: translateField(locale, this.#label),
      description: translateField(locale, this.#description),
      component: this.#component.build(),
    };
  }
}
