/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AbstractArgument } from "./abstract.argument.js";
import { ApplicationCommandOptionType } from "discord-api-types/v10";
import { ChoiceArgument } from "./choice.argument.js";
import { LocalizationString } from "#messages";
import { GuildSearchBy } from "@statsify/contract";

class GuildQueryArgument extends AbstractArgument {
  description: LocalizationString;
  name = "query";
  type = ApplicationCommandOptionType.String;
  required = false;

  constructor() {
    super();
    this.description = (t) => t("arguments.guild-query");
  }
}

class GuildTypeArgument extends ChoiceArgument {
  constructor() {
    super({
      name: "type",
      required: false,
      choices: [
        ["name", GuildSearchBy.Name],
        ["player", GuildSearchBy.Player],
        ["id", GuildSearchBy.Id],
      ],
    });

    this.description = (t) => t("arguments.guild-type");
  }
}

export const GuildArgument = [GuildQueryArgument, GuildTypeArgument];
