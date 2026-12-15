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
  type CommandContext,
  type LocalizeFunction,
  type Page,
  paginate,
  PlayerArgument,
} from "@statsify/discord";
import { FISHING_PAGES, type FishingPage, FishingProfile } from "./fishing.profile.js";
import { GENERAL_MODES } from "@statsify/schemas";
import { getBackground, getLogo } from "@statsify/assets";
import { getTheme } from "#themes";
import { mapBackground } from "#constants";
import { render } from "@statsify/rendering";

const PAGE_LABELS: Record<FishingPage, (t: LocalizeFunction) => string> = {
  overview: (t) => t("stats.fishing.pages.overview"),
  mythicals: (t) => t("stats.fishing.pages.mythicals"),
};

@Command({ description: (t) => t("commands.fishing"), args: [PlayerArgument] })
export class FishingCommand {
  readonly #apiService: ApiService;

  constructor(apiService: ApiService) {
    this.#apiService = apiService;
  }

  async run(context: CommandContext) {
    const user = context.getUser();
    const player = await this.#apiService.getPlayer(context.option("player"), user);

    const [logo, skin, badge, background] = await Promise.all([
      getLogo(user),
      this.#apiService.getPlayerSkin(player.uuid, user),
      this.#apiService.getUserBadge(player.uuid),
      getBackground(...mapBackground(GENERAL_MODES, GENERAL_MODES.getApiModes()[0])),
    ]);

    const pages: Page[] = FISHING_PAGES.map((page) => ({
      label: PAGE_LABELS[page],
      generator: (t) =>
        render(
          <FishingProfile
            player={player}
            skin={skin}
            background={background}
            logo={logo}
            t={t}
            user={user}
            badge={badge}
            time="LIVE"
            page={page}
          />,
          getTheme(user)
        ),
    }));

    return paginate(context, pages);
  }
}
