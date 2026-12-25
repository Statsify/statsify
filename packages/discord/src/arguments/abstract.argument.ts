/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  LocalizationString,
  getLocalizeFunction,
  translateField,
  translateToAllLanguages,
} from "#messages";
import type {
  APIApplicationCommandOptionChoice,
  ApplicationCommandOptionType,
  ChannelType,
} from "discord-api-types/v10";
import type { AutocompleteType } from "@statsify/api-client";
import type { CommandContext } from "#command";

export interface AbstractArgument {
  autocompleteHandler?(
    context: CommandContext
  ): APIApplicationCommandOptionChoice[] | Promise<APIApplicationCommandOptionChoice[]>;

  autocompleteType?(context: CommandContext): AutocompleteType | undefined;
}

export abstract class AbstractArgument {
  abstract name: string;
  abstract description: LocalizationString;
  abstract type: ApplicationCommandOptionType;
  abstract required: boolean;
  choices?: APIApplicationCommandOptionChoice[];
  channel_types?: ChannelType;
  min_value?: number;
  max_value?: number;
  autocomplete?: boolean;

  toJSON() {
    const description = translateField(getLocalizeFunction("en_US"), this.description);

    return {
      name: this.name,
      description,
      description_localizations: translateToAllLanguages(this.description),
      type: this.type,
      required: this.required,
      choices: this.choices,
      channel_types: this.channel_types,
      min_value: this.min_value,
      max_value: this.max_value,
      autocomplete: this.autocomplete,
    };
  }

  equals(other: AbstractArgument): boolean {
    const d = this.toJSON();

    if (
      d.name !== other.name ||
      d.description !== other.description ||
      d.type !== other.type ||
      d.required !== other.required ||
      d.channel_types !== other.channel_types ||
      d.min_value !== other.min_value ||
      d.max_value !== other.max_value ||
      d.autocomplete !== other.autocomplete ||
      Boolean(d.choices) !== Boolean(other.choices)
    ) {
      return false;
    }

    if (d.choices && other.choices) {
      if (d.choices.length !== other.choices.length) return false;

      for (let i = 0; i < d.choices.length; i++)
        if (
          d.choices[i].name !== other.choices[i].name ||
          d.choices[i].value !== other.choices[i].value
        ) {
          return false;
        }
    }

    return true;
  }
}
