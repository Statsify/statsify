/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ApiService,
  Command,
  CommandContext,
  Page,
  paginate,
  PlayerArgument,
  SubCommand,
} from "@statsify/discord";
import { QUEST_MODES, QuestTime } from "@statsify/schemas";
import { QuestProfileProps, QuestsProfile } from "./quests.profile.js";
import { all } from "better-all";
import { getAllGameIcons, getBackground, getLogo } from "@statsify/assets";
import { getTheme } from "#themes";
import { mapBackground } from "#constants";
import { render } from "@statsify/rendering";

@Command({ description: (t) => t("commands.quests") })
export class QuestsCommand {
  readonly #modes = QUEST_MODES;

  readonly #apiService: ApiService;

  constructor(apiService: ApiService) {
    this.#apiService = apiService;
  }

  @SubCommand({
    description: (t) => t("commands.quests-overall"),
    args: [PlayerArgument],
  })
  async overall(context: CommandContext) {
    return this.#run(context, QuestTime.Overall);
  }

  @SubCommand({
    description: (t) => t("commands.quests-monthly"),
    args: [PlayerArgument],
  })
  async monthly(context: CommandContext) {
    return this.#run(context, QuestTime.Monthly);
  }

  @SubCommand({
    description: (t) => t("commands.quests-weekly"),
    args: [PlayerArgument],
  })
  async weekly(context: CommandContext) {
    return this.#run(context, QuestTime.Weekly);
  }

  @SubCommand({
    description: (t) => t("commands.quests-daily"),
    args: [PlayerArgument],
  })
  async daily(context: CommandContext) {
    return this.#run(context, QuestTime.Daily);
  }

  #getProfile(props: QuestProfileProps): JSX.Element {
    return <QuestsProfile {...props} />;
  }

  async #run(context: CommandContext, time: QuestTime) {
    const user = context.getUser();
    const tag = context.option<string>("player");

    const apiService = this.#apiService;
    const selfUuid = apiService.selfUuid(tag, user);

    const { player, logo, skin, badge, gameIcons, verifiedLogo, crossLogo } = await all({
      player: () => apiService.getPlayer(tag, user),
      logo: () => getLogo(user),
      async skin() {
        return apiService.getPlayerSkin(selfUuid ?? (await this.$.player).uuid, user);
      },
      async badge() {
        return apiService.getUserBadge(selfUuid ?? (await this.$.player).uuid);
      },
      gameIcons: () => getAllGameIcons(),
      verifiedLogo: () => getLogo("verified", 28),
      crossLogo: () => getLogo("cross", 28),
    });

    const { quests } = player.stats;
    let modes = this.#modes.getModes();

    // Currently only SkyWars has a monthly quest so it is useless to show other modes
    if (time === QuestTime.Monthly) {
      // Filter for objects with more than 1 field (the total field)
      modes = modes.filter((mode) => mode.api === "overall" || Object.entries(quests.monthly[mode.api]).length > 1);
    }

    const pages: Page[] = modes
      .map((mode) => ({
        label: mode.formatted,
        emoji: mode.api !== "overall" && ((t) => t(`emojis:games.${mode.api}`)),
        generator: async (t) => {
          const background = await getBackground(...mapBackground(this.#modes, mode.api));

          const profile = this.#getProfile({
            player,
            skin,
            background,
            logo,
            t,
            user,
            badge,
            time,
            mode: { ...mode, submode: undefined },
            gameIcons,
            logos: [crossLogo, verifiedLogo],
          });

          return render(profile, getTheme(user));
        },
      }));

    return paginate(context, pages);
  }
}
