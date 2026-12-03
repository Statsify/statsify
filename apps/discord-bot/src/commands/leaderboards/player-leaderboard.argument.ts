/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import Fuse from "fuse.js";
import {
  APIApplicationCommandOptionChoice,
  ApplicationCommandOptionType,
} from "discord-api-types/v10";
import { AbstractArgument, CommandContext, LocalizationString } from "@statsify/discord";
import { ClassMetadata, METADATA_KEY, PlayerStats, getLeaderboardFields } from "@statsify/schemas";
import { removeFormatting } from "@statsify/util";

const entries = Object.entries(
  Reflect.getMetadata(METADATA_KEY, PlayerStats.prototype) as ClassMetadata
);

const FUSE_OPTIONS = {
  keys: ["name", "key"],
  includeScore: false,
  shouldSort: true,
  isCaseSensitive: false,
  threshold: 0.3,
  ignoreLocation: true,
};

const fields = entries.reduce(
  (acc, [prefix, value]) => {
    const list = getLeaderboardFields(value.type.type).map(([key, { leaderboard }]) => ({
      value: key,
      name: removeFormatting(leaderboard.name),
    }));

    const fuse = new Fuse(list, FUSE_OPTIONS);
    acc[prefix as keyof PlayerStats] = [fuse, list];

    return acc;
  },
  {} as Record<
    keyof PlayerStats,
    [Fuse<APIApplicationCommandOptionChoice<string>>, APIApplicationCommandOptionChoice[]]
  >
);

export class PlayerLeaderboardArgument extends AbstractArgument {
  name = "leaderboard";
  description: LocalizationString;
  type = ApplicationCommandOptionType.String;
  required = true;
  autocomplete = true;

  #prefix: keyof PlayerStats;

  constructor(prefix: keyof PlayerStats) {
    super();
    this.#prefix = prefix;

    this.description = (t) => t("arguments.player-leaderboard");
  }

  autocompleteHandler(context: CommandContext): APIApplicationCommandOptionChoice[] {
    const currentValue = context.option<string>(this.name, "").toLowerCase();

    const [fuse, list] = fields[this.#prefix];

    if (!currentValue) return list.slice(0, 25);

    return fuse
      .search(currentValue)
      .map((result) => result.item)
      .slice(0, 25);
  }
}
