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
  type IMessage,
  type LocalizeFunction,
  type Page,
  PlayerArgument,
  SubCommand,
  paginate,
} from "@statsify/discord";
import { Container } from "typedi";
import {
  SKYBLOCK_CARDS,
  type SkyBlockCard,
  type SkyBlockCardName,
  type SkyBlockProfile,
  getSkyBlockBackground,
  getSkyBlockHeading,
  getSkyBlockTitle,
} from "./cards.js";
import { ItemArgument } from "./item.argument.js";
import { type ItemIcons, loadItemIcons } from "./components/ItemSlot.js";
import { getItemIcon } from "./icons.js";
import { PRICE_ICON_SIZE, SkyBlockPriceProfile } from "./price.profile.js";
import { SkyBlockBingoProfile } from "./bingo.profile.js";
import { SkyBlockCalendarProfile } from "./calendar.profile.js";
import { SkyBlockLeaderboardArgument } from "#commands/leaderboards/skyblock-leaderboard.argument";
import { SkyBlockLeaderboardSubCommand } from "#commands/leaderboards/skyblock-leaderboard.subcommand";
import { SkyBlockRanksProfile } from "./ranks.profile.js";
import { getLogo } from "@statsify/assets";
import { getTheme } from "#themes";
import { render } from "@statsify/rendering";
import type { Image } from "skia-canvas";
import type { GameMode, SkyBlockProfileView } from "@statsify/skyblock";
import type { User } from "@statsify/schemas";

const GAME_MODE_EMOJI: Record<GameMode, string | false> = {
  normal: false,
  ironman: "♻️",
  stranded: "🏝️",
  bingo: "🎯",
};

export interface SkyBlockProfileProps {
  profile: SkyBlockProfileView;
  title: string;
  subtitle: string;
  skin: Image;
  badge?: Image;
  background: Image;
  logo: Image;
  user: User | null;
  t: LocalizeFunction;
  icons: ItemIcons;
}

@Command({ description: (t) => t("commands.skyblock"), cooldown: 10 })
export class SkyBlockCommand {
  readonly #apiService: ApiService;
  readonly #loadHead = (hash: string) => this.#apiService.getSkyBlockHead(hash);

  constructor(apiService: ApiService) {
    this.#apiService = apiService;
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-profile"),
    args: [PlayerArgument],
  })
  profile(context: CommandContext) {
    return this.#run(context, "profile");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-networth"),
    args: [PlayerArgument],
  })
  networth(context: CommandContext) {
    return this.#run(context, "networth");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-skills"),
    args: [PlayerArgument],
  })
  skills(context: CommandContext) {
    return this.#run(context, "skills");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-pets"),
    args: [PlayerArgument],
  })
  pets(context: CommandContext) {
    return this.#run(context, "pets");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-hotm"),
    args: [PlayerArgument],
  })
  hotm(context: CommandContext) {
    return this.#run(context, "hotm");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-slayers"),
    args: [PlayerArgument],
  })
  slayers(context: CommandContext) {
    return this.#run(context, "slayers");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-dungeons"),
    args: [PlayerArgument],
  })
  dungeons(context: CommandContext) {
    return this.#run(context, "dungeons");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-accessories"),
    args: [PlayerArgument],
  })
  accessories(context: CommandContext) {
    return this.#run(context, "accessories");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-level"),
    args: [PlayerArgument],
  })
  level(context: CommandContext) {
    return this.#run(context, "level");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-crimson"),
    args: [PlayerArgument],
  })
  crimson(context: CommandContext) {
    return this.#run(context, "crimson");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-fishing"),
    args: [PlayerArgument],
  })
  fishing(context: CommandContext) {
    return this.#run(context, "fishing");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-jacob"),
    args: [PlayerArgument],
  })
  jacob(context: CommandContext) {
    return this.#run(context, "jacob");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-garden"),
    args: [PlayerArgument],
  })
  garden(context: CommandContext) {
    return this.#run(context, "garden");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-chocolate"),
    args: [PlayerArgument],
  })
  chocolate(context: CommandContext) {
    return this.#run(context, "chocolate");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-hotf"),
    args: [PlayerArgument],
  })
  hotf(context: CommandContext) {
    return this.#run(context, "hotf");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-collections"),
    args: [PlayerArgument],
    group: "more",
  })
  collections(context: CommandContext) {
    return this.#run(context, "collections");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-minions"),
    args: [PlayerArgument],
    group: "more",
  })
  minions(context: CommandContext) {
    return this.#run(context, "minions");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-bestiary"),
    args: [PlayerArgument],
    group: "more",
  })
  bestiary(context: CommandContext) {
    return this.#run(context, "bestiary");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-stats"),
    args: [PlayerArgument],
    group: "more",
  })
  stats(context: CommandContext) {
    return this.#run(context, "stats");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-attributes"),
    args: [PlayerArgument],
    group: "more",
  })
  attributes(context: CommandContext) {
    return this.#run(context, "attributes");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-gear"),
    args: [PlayerArgument],
    group: "more",
  })
  gear(context: CommandContext) {
    return this.#run(context, "gear");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-museum"),
    args: [PlayerArgument],
    group: "more",
  })
  museum(context: CommandContext) {
    return this.#run(context, "museum");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-rift"),
    args: [PlayerArgument],
    group: "more",
  })
  rift(context: CommandContext) {
    return this.#run(context, "rift");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-experiments"),
    args: [PlayerArgument],
    group: "more",
  })
  experiments(context: CommandContext) {
    return this.#run(context, "experiments");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-misc"),
    args: [PlayerArgument],
    group: "more",
  })
  misc(context: CommandContext) {
    return this.#run(context, "misc");
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-ranks"),
    args: [PlayerArgument],
    group: "more",
  })
  async ranks(context: CommandContext): Promise<IMessage> {
    const user = context.getUser();
    const t = context.t();
    const ranks = await this.#apiService.getSkyBlockRankings(context.option("player"), user);

    const [logo, skin, badge, background] = await Promise.all([
      getLogo(user),
      this.#apiService.getPlayerSkin(ranks.uuid, user),
      this.#apiService.getUserBadge(ranks.uuid),
      getSkyBlockBackground(),
    ]);

    const canvas = render(
      <SkyBlockRanksProfile
        ranks={ranks}
        skin={skin}
        badge={badge}
        background={background}
        logo={logo}
        user={user}
        t={t}
        title={getSkyBlockHeading(t("skyblock.titles.ranks"))}
      />,
      getTheme(user)
    );

    return {
      files: [
        {
          name: "skyblock.png",
          data: await canvas.toBuffer("png"),
          type: "image/png",
        },
      ],
    };
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-calendar"),
    group: "more",
  })
  async calendar(context: CommandContext): Promise<IMessage> {
    const user = context.getUser();
    const t = context.t();

    const [mayor, logo, background] = await Promise.all([
      this.#apiService.getSkyBlockMayor(),
      getLogo(user),
      getSkyBlockBackground(),
    ]);

    const canvas = render(
      <SkyBlockCalendarProfile
        now={Date.now()}
        mayor={mayor}
        background={background}
        logo={logo}
        user={user}
        t={t}
        title={getSkyBlockHeading(t("skyblock.titles.calendar"))}
      />,
      getTheme(user)
    );

    return {
      files: [
        {
          name: "skyblock.png",
          data: await canvas.toBuffer("png"),
          type: "image/png",
        },
      ],
    };
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-bingo"),
    args: [PlayerArgument],
    group: "more",
  })
  async bingo(context: CommandContext): Promise<IMessage> {
    const user = context.getUser();
    const t = context.t();
    const bingo = await this.#apiService.getSkyBlockBingo(context.option("player"), user);

    const [logo, skin, badge, background] = await Promise.all([
      getLogo(user),
      this.#apiService.getPlayerSkin(bingo.uuid, user),
      this.#apiService.getUserBadge(bingo.uuid),
      getSkyBlockBackground(),
    ]);

    const canvas = render(
      <SkyBlockBingoProfile
        bingo={bingo}
        now={Date.now()}
        skin={skin}
        badge={badge}
        background={background}
        logo={logo}
        user={user}
        t={t}
        title={`${getSkyBlockHeading(t("skyblock.titles.bingo"))} §r(§e${bingo.name}§r)`}
      />,
      getTheme(user)
    );

    return {
      files: [
        {
          name: "skyblock.png",
          data: await canvas.toBuffer("png"),
          type: "image/png",
        },
      ],
    };
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-leaderboard"),
    args: [SkyBlockLeaderboardArgument],
  })
  leaderboard(context: CommandContext) {
    return Container.get(SkyBlockLeaderboardSubCommand).leaderboard(context);
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-price"),
    args: [new ItemArgument()],
  })
  async price(context: CommandContext): Promise<IMessage> {
    const user = context.getUser();
    const price = await this.#apiService.getSkyBlockPrice(context.option("item"));

    const [icon, logo, background] = await Promise.all([
      price.texture &&
        getItemIcon(price.texture, { size: PRICE_ICON_SIZE, loadHead: this.#loadHead }),
      getLogo(user),
      getSkyBlockBackground(),
    ]);

    const canvas = render(
      <SkyBlockPriceProfile
        price={price}
        icon={icon}
        background={background}
        logo={logo}
        user={user}
        t={context.t()}
      />,
      getTheme(user)
    );

    return {
      files: [
        {
          name: "price.png",
          data: await canvas.toBuffer("png"),
          type: "image/png",
        },
      ],
    };
  }

  async #run(context: CommandContext, name: SkyBlockCardName) {
    const card: SkyBlockCard = SKYBLOCK_CARDS[name];
    const user = context.getUser();
    const shown = await this.#apiService.getSkyBlockProfile(
      context.option("player"),
      card.sections,
      user
    );

    const views = new Map([[shown.id, Promise.resolve(shown)]]);
    const getView = (id: string) => {
      let view = views.get(id);
      if (!view) {
        view = this.#apiService.getSkyBlockProfile(shown.uuid, card.sections, user, id);
        view.catch(() => views.delete(id));
        views.set(id, view);
      }

      return view;
    };

    const [logo, skin, badge, background] = await Promise.all([
      getLogo(user),
      this.#apiService.getPlayerSkin(shown.uuid, user),
      this.#apiService.getUserBadge(shown.uuid),
      getSkyBlockBackground(),
    ]);

    const generator =
      (id: string, Profile: SkyBlockProfile, getIcons = card.icons) =>
      async (t: LocalizeFunction) => {
        const view = await getView(id);
        const icons = await loadItemIcons(getIcons?.(view.member) ?? [], this.#loadHead);
        const canvas = render(
          <Profile
            profile={view}
            {...getSkyBlockTitle(t, view, card)}
            skin={skin}
            badge={badge}
            background={background}
            logo={logo}
            user={user}
            t={t}
            icons={icons}
          />,
          getTheme(user)
        );

        return {
          files: [
            {
              name: "skyblock.png",
              data: await canvas.toBuffer("png"),
              type: "image/png",
            },
          ],
          attachments: [],
        };
      };

    const summaries = [shown, ...shown.profiles.filter(({ id }) => id !== shown.id)];
    const pages: Page[] = summaries.map(({ id, cuteName, gameMode }) => {
      const page = { label: cuteName, emoji: GAME_MODE_EMOJI[gameMode] };

      if (Array.isArray(card.profile)) {
        const subPages = card.profile.map(({ label, profile, icons }) => ({
          label,
          generator: generator(id, profile, icons),
        }));
        return { ...page, subPages };
      }

      return { ...page, generator: generator(id, card.profile) };
    });

    return paginate(context, pages, { menu: true });
  }
}
