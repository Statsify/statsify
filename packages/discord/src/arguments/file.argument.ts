/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AbstractArgument } from "./abstract.argument.js";
import { ApplicationCommandOptionType } from "discord-api-types/v10";
import { LocalizationString } from "#messages";

export class FileArgument extends AbstractArgument {
  description: LocalizationString;
  type = ApplicationCommandOptionType.Attachment;

  name: string;
  required: boolean;

  constructor(name = "file", required = false) {
    super();
    this.name = name;
    this.required = required;

    this.description = (t) => t("arguments.file");
  }
}
