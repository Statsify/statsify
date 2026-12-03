/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ApiService, CommandContext, SubCommand } from "@statsify/discord";
import { BaseLeaderboardCommand } from "./base.leaderboard-command.js";
import { GuildLeaderboardArgument } from "./guild-leaderboard.argument.js";
import { Service } from "typedi";
import { getBackground } from "@statsify/assets";

@Service()
export class GuildLeaderboardSubCommand extends BaseLeaderboardCommand {
  protected readonly apiService: ApiService;

  constructor(apiService: ApiService) {
    super();
    this.apiService = apiService;
  }

  @SubCommand({
    description: (t) => t("commands.guild-leaderboard"),
    args: [GuildLeaderboardArgument],
  })
  async leaderboard(context: CommandContext) {
    const leaderboard = context.option<string>("leaderboard");

    const field = leaderboard.replaceAll(" ", ".");
    const background = await getBackground("hypixel", "overall");

    return this.createLeaderboard({
      context,
      background,
      field,
      getLeaderboard: this.apiService.getGuildLeaderboard.bind(this.apiService),
      type: "guild",
    });
  }
}
