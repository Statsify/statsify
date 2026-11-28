/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIApplicationCommandOptionChoice } from "discord-api-types/v10";
import { AbstractArgument } from "./abstract.argument.js";
import { ApiService } from "#services";
import { ApplicationCommandOptionType } from "discord-api-types/v10";
import { AutocompleteType, GuildQuery, MAX_GUILD_NAME_LENGTH } from "@statsify/api-client";
import { ChoiceArgument } from "./choice.argument.js";
import type { CommandContext } from "#command";
import { Container } from "typedi";
import { LocalizationString } from "#messages";
import { PlayerArgument } from "./player.argument.js";
import { autocompleteNames } from "./autocomplete.js";

const apiClient = Container.get(ApiService);

class GuildQueryArgument extends AbstractArgument {
  public description: LocalizationString;
  public name = "query";
  public type = ApplicationCommandOptionType.String;
  public required = false;
  public autocomplete = true;

  private playerArgument = new PlayerArgument(this.name);

  public constructor() {
    super();
    this.description = (t) => t("arguments.guild-query");
  }

  public async autocompleteHandler(
    context: CommandContext
  ): Promise<APIApplicationCommandOptionChoice[]> {
    const type = context.option<GuildQuery>("type");

    if (type === GuildQuery.PLAYER) return this.playerArgument.autocompleteHandler(context);
    if (type === GuildQuery.ID) return [];

    const query = context.option<string>(this.name, "");
    const userId = context.getInteraction().getUserId();

    return autocompleteNames(query, MAX_GUILD_NAME_LENGTH, () =>
      apiClient.getAutocomplete(AutocompleteType.GUILD, userId, query)
    );
  }

  public autocompleteType(context: CommandContext) {
    const type = context.option<GuildQuery>("type");
    if (type === GuildQuery.ID) return undefined;
    return type === GuildQuery.PLAYER ? AutocompleteType.PLAYER : AutocompleteType.GUILD;
  }
}

class GuildTypeArgument extends ChoiceArgument {
  public constructor() {
    super({
      name: "type",
      required: false,
      choices: [
        ["name", GuildQuery.NAME],
        ["player", GuildQuery.PLAYER],
        ["id", GuildQuery.ID],
      ],
    });

    this.description = (t) => t("arguments.guild-type");
  }
}

export const GuildArgument = [GuildQueryArgument, GuildTypeArgument];
