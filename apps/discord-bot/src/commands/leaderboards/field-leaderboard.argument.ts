/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import Fuse from "fuse.js";
import {
  type APIApplicationCommandOptionChoice,
  ApplicationCommandOptionType,
} from "discord-api-types/v10";
import { AbstractArgument, type CommandContext, type LocalizationString } from "@statsify/discord";
import { FUSE_OPTIONS } from "./player-leaderboard.argument.js";

type FieldChoice = { name: string; value: string };

export abstract class FieldLeaderboardArgument extends AbstractArgument {
  name = "leaderboard";
  description: LocalizationString;
  type = ApplicationCommandOptionType.String;
  required = true;
  autocomplete = true;

  readonly #choices: FieldChoice[];
  readonly #fuse: Fuse<FieldChoice>;

  constructor(choices: FieldChoice[], description: LocalizationString) {
    super();
    this.description = description;
    this.#choices = choices;
    this.#fuse = new Fuse(choices, FUSE_OPTIONS);
  }

  autocompleteHandler(context: CommandContext): APIApplicationCommandOptionChoice[] {
    const currentValue = context.option<string>(this.name, "").toLowerCase();

    if (!currentValue) return this.#choices.slice(0, 25);

    return this.#fuse
      .search(currentValue)
      .map((result) => result.item)
      .slice(0, 25);
  }
}
