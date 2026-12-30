/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { FieldLeaderboardArgument } from "./field-leaderboard.argument.js";
import { Guild, getLeaderboardFields } from "@statsify/schemas";
import { removeFormatting } from "@statsify/util";

const list = getLeaderboardFields(Guild).map(([key, { leaderboard }]) => ({
  value: key,
  name: removeFormatting(leaderboard.name),
}));

export class GuildLeaderboardArgument extends FieldLeaderboardArgument {
  constructor() {
    super(list, (t) => t("arguments.guild-leaderboard"));
  }
}
