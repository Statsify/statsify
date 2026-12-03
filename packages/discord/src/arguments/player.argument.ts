/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  APIApplicationCommandOptionChoice,
  ApplicationCommandOptionType,
} from "discord-api-types/v10";
import { AbstractArgument } from "./abstract.argument.js";
import { ApiService } from "#services";
import { AutocompleteType, MAX_PLAYER_NAME_LENGTH } from "@statsify/api-client";
import { CommandContext } from "#command";
import { Container } from "typedi";
import { LocalizationString } from "#messages";
import { autocompleteNames } from "./autocomplete.js";

const apiClient = Container.get(ApiService);

export class PlayerArgument extends AbstractArgument {
  description: LocalizationString;
  type = ApplicationCommandOptionType.String;
  autocomplete = true;

  name: string;
  required: boolean;

  constructor(name = "player", required = false) {
    super();
    this.name = name;
    this.required = required;

    this.description = (t) => t("arguments.player");
  }

  async autocompleteHandler(
    context: CommandContext
  ): Promise<APIApplicationCommandOptionChoice[]> {
    const query = context.option<string>(this.name).trim().toLowerCase();
    const userId = context.getInteraction().getUserId();
    return autocompleteNames(query, MAX_PLAYER_NAME_LENGTH, () =>
      apiClient.getAutocomplete(AutocompleteType.PLAYER, userId, query)
    );
  }

  public autocompleteType() {
    return AutocompleteType.PLAYER;
  }
}
