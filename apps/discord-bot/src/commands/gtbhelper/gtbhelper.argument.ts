/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  APIApplicationCommandOptionChoice,
  ApplicationCommandOptionType,
} from "discord-api-types/v10";
import { AbstractArgument, CommandContext, LocalizationString } from "@statsify/discord";
import { findSolutions } from "./find-solutions.js";

export class GTBHelperArgument extends AbstractArgument {
  name = "hint";
  description: LocalizationString;
  type = ApplicationCommandOptionType.String;
  required = true;
  autocomplete = true;

  constructor() {
    super();
    this.description = (t) => t("arguments.gtbhelper");
  }

  autocompleteHandler(
    context: CommandContext
  ): APIApplicationCommandOptionChoice[] {
    const hint = context.option<string>(this.name, "");

    return findSolutions(hint, 25).map((m) => ({
      name: m,
      value: m,
    }));
  }
}
