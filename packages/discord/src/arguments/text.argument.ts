/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AbstractArgument } from "./abstract.argument.js";
import { ApplicationCommandOptionType } from "discord-api-types/v10";
import { LocalizationString } from "#messages";

export class TextArgument extends AbstractArgument {
  type = ApplicationCommandOptionType.String;

  name: string;
  description: LocalizationString;
  required: boolean;

  constructor(
    name = "content",
    description: LocalizationString = (t) => t("arguments.text"),
    required = true,
    max_length?: number
  ) {
    super();
    this.name = name;
    this.description = description;
    this.required = required;
    this.max_length = max_length;
  }
}
