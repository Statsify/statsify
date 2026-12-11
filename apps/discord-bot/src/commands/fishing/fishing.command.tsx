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
import { type FishingSeasonalYear, GENERAL_MODES } from "@statsify/schemas";
import { arrayGroup } from "@statsify/util";
import { getBackground, getLogo } from "@statsify/assets";
import { getTheme } from "#themes";
import { mapBackground } from "#constants";
import { render } from "@statsify/rendering";

const PAGE_LABELS: Record<FishingPage, (t: LocalizeFunction) => string> = {
  overview: (t) => t("stats.fishing.pages.overview"),
  mythicals: (t) => t("stats.fishing.pages.mythicals"),
  specialsOne: (t) => t("stats.fishing.pages.specialsOne"),
  specialsTwo: (t) => t("stats.fishing.pages.specialsTwo"),
  collections: (t) => t("stats.fishing.pages.collections"),
  catchesOne: (t) => t("stats.fishing.pages.catchesOne"),
  catchesTwo: (t) => t("stats.fishing.pages.catchesTwo"),
  environments: (t) => t("stats.fishing.pages.environments"),
  seasonal: (t) => t("stats.fishing.pages.seasonal"),
  yearly: (t) => t("stats.fishing.pages.yearly"),
};

const yearsLabel = (years: FishingSeasonalYear[]) =>
  years.length === 1 ? years[0].year : `${years[0].year}-${years.at(-1)!.year}`;

@Command({ description: (t) => t("commands.fishing"), args: [PlayerArgument] })
export class FishingCommand {
  readonly #apiService: ApiService;

  constructor(apiService: ApiService) {
    this.#apiService = apiService;
  }

  async run(context: CommandContext) {
    const user = context.getUser();
    const player = await this.#apiService.getPlayer(context.option("player"), user);
    const { seasonal } = player.stats.general.fishing;

    const [logo, skin, badge, background] = await Promise.all([
      getLogo(user),
      this.#apiService.getPlayerSkin(player.uuid, user),
      this.#apiService.getUserBadge(player.uuid),
      getBackground(...mapBackground(GENERAL_MODES, GENERAL_MODES.getApiModes()[0])),
    ]);

    const yearGroups = arrayGroup(seasonal.toReversed(), 3);
    const pages = FISHING_PAGES.filter((page) => page !== "yearly" || yearGroups.length > 0);

    const renderPage = (
      t: LocalizeFunction,
      page: FishingPage,
      seasonalYears: FishingSeasonalYear[]
    ) =>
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
          pageNumber={pages.indexOf(page)}
          pageCount={pages.length}
          seasonalYears={seasonalYears}
        />,
        getTheme(user)
      );

    return paginate(
      context,
      pages.map((page): Page => {
        const label = PAGE_LABELS[page];

        if (page === "yearly") {
          return {
            label,
            subPages: yearGroups.map((years) => ({
              label: yearsLabel(years),
              generator: (t) => renderPage(t, page, years),
            })),
          };
        }

        return { label, generator: (t) => renderPage(t, page, []) };
      })
    );
  }
}
