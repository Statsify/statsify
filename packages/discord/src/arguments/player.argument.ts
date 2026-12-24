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
import { CommandContext } from "#command";
import { LocalizationString } from "#messages";
import { client } from "@statsify/api-client";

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

  async autocompleteHandler(context: CommandContext): Promise<APIApplicationCommandOptionChoice[]> {
    const input = context.option<string>(this.name).trim().toLowerCase();

    const searched = { name: input, value: input };

    if (input.length > 16) return [searched];

    const [error, suggestions] = await client.search.players({ query: { q: input } });

    if (error) {
      // TODO: handle error better
      console.error(error);
      return [];
    }

    let results = suggestions.map((p) => ({ name: p, value: p }));

    if (
      input &&
      (suggestions.length === 0 || !suggestions.some((p) => p.toLowerCase() === input))
    ) {
      results = results.slice(0, 24);
      results.push(searched);
    }

    return results;
  }
}
