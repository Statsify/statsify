/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

// Container.get below needs Reflect.getMetadata, and tests load this file without the index
import "reflect-metadata";
import {
  APIApplicationCommandOptionChoice,
  ApplicationCommandOptionType,
} from "discord-api-types/v10";
import { AbstractArgument } from "./abstract.argument.js";
import { ApiService } from "#services";
import { CommandContext } from "#command";
import { Container } from "typedi";
import { LocalizationString } from "#messages";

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

  async autocompleteHandler(context: CommandContext): Promise<APIApplicationCommandOptionChoice[]> {
    const query = context.option<string>(this.name).trim().toLowerCase();

    const searched = { name: query, value: query };

    if (query.length > 16) return [searched];

    const players = await apiClient.getPlayerAutocomplete(query);

    let results = players.map((p) => ({ name: p, value: p }));

    if (query && (players.length === 0 || !players.some((p) => p.toLowerCase() === query))) {
      results = results.slice(0, 24);
      results.push(searched);
    }

    return results;
  }
}
