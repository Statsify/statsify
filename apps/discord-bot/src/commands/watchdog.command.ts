/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ApiService, Command, EmbedBuilder } from "@statsify/discord";
import { STATUS_COLORS } from "@statsify/logger";

@Command({
  description: (t) => t("commands.watchdog"),
})
export class WatchdogCommand {
  readonly #apiService: ApiService;

  constructor(apiService: ApiService) {
    this.#apiService = apiService;
  }

  async run() {
    const watchdog = await this.#apiService.getWatchdog();

    const embed = new EmbedBuilder()
      .title("Watchdog Ban Stats")
      .field(
        "Overall",
        (t) =>
          `\`•\` **Lifetime**: \`${t(watchdog.overall.bans)}\`\n\`•\` **Last Day**: \`${t(
            watchdog.overall.lastDay
          )}\``
      )
      .field(
        "Watchdog",
        (t) =>
          `\`•\` **Lifetime**: \`${t(
            watchdog.watchdog.bans
          )}\`\n\`•\` **Last Day**: \`${t(
            watchdog.watchdog.lastDay
          )}\`\n\`•\` **Last Minute**: \`${t(watchdog.watchdog.lastMinute)}\``
      )
      .field(
        "Staff",
        (t) =>
          `\`•\` **Lifetime**: \`${t(watchdog.staff.bans)}\`\n\`•\` **Last Day**: \`${t(
            watchdog.staff.lastDay
          )}\``
      )
      .color(STATUS_COLORS.info);

    return {
      embeds: [embed],
    };
  }
}
