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
  type SubPage,
  paginate,
  scrollingPagination,
} from "@statsify/discord";
import { AUCTIONS_PER_PAGE, SkyBlockAuctionsProfile } from "./auctions.profile.js";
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
import { PRICE_ICON_SIZE, SkyBlockPriceProfile } from "./price.profile.js";
import { SkyBlockBingoProfile } from "./bingo.profile.js";
import { SkyBlockCalendarProfile } from "./calendar.profile.js";
import { SkyBlockLeaderboardArgument } from "#commands/leaderboards/skyblock-leaderboard.argument";
import { SkyBlockLeaderboardSubCommand } from "#commands/leaderboards/skyblock-leaderboard.subcommand";
import { arrayGroup } from "@statsify/util";
import { getItemIcon } from "./icons.js";
import { getLogo } from "@statsify/assets";
import { getTheme } from "#themes";
import { render } from "@statsify/rendering";
import type { BaseProfileProps } from "#commands/base.hypixel-command";
import type {
  GameMode,
  MemberView,
  SkyBlockProfileView,
  SkyBlockSection,
} from "@statsify/skyblock";
import type { User } from "@statsify/schemas";

const GAME_MODE_EMOJI: Record<GameMode, string | false> = {
  normal: false,
  ironman: "♻️",
  stranded: "🏝️",
  bingo: "🎯",
};

export interface SkyBlockProfileProps<S extends SkyBlockSection = never> extends Omit<
  BaseProfileProps,
  "player" | "time"
> {
  profile: SkyBlockProfileView<Pick<MemberView, S>>;
  title: string;
  subtitle: string;
  icons: ItemIcons;
}

async function toReply(card: JSX.Element, user: User | null, name = "skyblock.png") {
  const canvas = render(card, getTheme(user));
  return { files: [{ name, data: await canvas.toBuffer("png"), type: "image/png" }] };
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

    return toReply(
      <SkyBlockCalendarProfile
        now={Date.now()}
        mayor={mayor}
        background={background}
        logo={logo}
        user={user}
        t={t}
        title={getSkyBlockHeading(t("skyblock.titles.calendar"))}
      />,
      user
    );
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

    const header = await this.#getHeader(bingo.uuid, user);

    return toReply(
      <SkyBlockBingoProfile
        bingo={bingo}
        now={Date.now()}
        {...header}
        t={t}
        title={`${getSkyBlockHeading(t("skyblock.titles.bingo"))} §r(§e${bingo.name}§r)`}
      />,
      user
    );
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-auctions"),
    args: [PlayerArgument],
  })
  async auctions(context: CommandContext) {
    const user = context.getUser();
    const auctions = await this.#apiService.getSkyBlockAuctions(context.option("player"), user);
    const { listings } = auctions;

    const header = await this.#getHeader(auctions.uuid, user);
    const now = Date.now();
    const pages = listings.length > 0 ? arrayGroup(listings, AUCTIONS_PER_PAGE) : [listings];

    return scrollingPagination(
      context,
      pages.map((shown) => async (t) => {
        const icons = await loadItemIcons(shown, this.#loadHead);

        return render(
          <SkyBlockAuctionsProfile
            auctions={auctions}
            shown={shown}
            icons={icons}
            now={now}
            {...header}
            t={t}
            title={getSkyBlockHeading(t("skyblock.titles.auctions"))}
          />,
          getTheme(user)
        );
      })
    );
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

    return toReply(
      <SkyBlockPriceProfile
        price={price}
        icon={icon}
        background={background}
        logo={logo}
        user={user}
        t={context.t()}
      />,
      user,
      "price.png"
    );
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-price"),
    args: [new ItemArgument()],
  })
  bazaar(context: CommandContext) {
    return this.price(context);
  }

  async #getHeader(uuid: string, user: User | null) {
    const [logo, skin, badge, background] = await Promise.all([
      getLogo(user),
      this.#apiService.getPlayerSkin(uuid, user),
      this.#apiService.getUserBadge(uuid),
      getSkyBlockBackground(),
    ]);

    return { logo, skin, badge, background, user };
  }

  async #run(context: CommandContext, name: SkyBlockCardName) {
    const card: SkyBlockCard = SKYBLOCK_CARDS[name];
    const { sections, profile: cardProfile } = card;
    const user = context.getUser();
    const firstView = await this.#apiService.getSkyBlockProfile(
      context.option("player"),
      sections,
      user
    );

    const header = await this.#getHeader(firstView.uuid, user);
    const views = new Map([[firstView.id, Promise.resolve(firstView)]]);

    const getView = (id: string) => {
      let view = views.get(id);

      if (!view) {
        view = this.#apiService.getSkyBlockProfile(firstView.uuid, sections, user, id);
        view.catch(() => views.delete(id));
        views.set(id, view);
      }

      return view;
    };

    const drawPage = async (
      t: LocalizeFunction,
      id: string,
      Profile: SkyBlockProfile,
      getIcons = card.icons
    ) => {
      const view = await getView(id);
      const icons = await loadItemIcons(getIcons?.(view.member) ?? [], this.#loadHead);

      const reply = await toReply(
        <Profile
          profile={view}
          {...getSkyBlockTitle(t, view, card)}
          {...header}
          t={t}
          icons={icons}
        />,
        user
      );

      return { ...reply, attachments: [] };
    };

    const otherProfiles = firstView.profiles.filter(({ id }) => id !== firstView.id);

    const pages = [firstView, ...otherProfiles].map(({ id, cuteName, gameMode }): Page => {
      const pageInput = { label: cuteName, emoji: GAME_MODE_EMOJI[gameMode] };

      if (!Array.isArray(cardProfile))
        return { ...pageInput, generator: (t) => drawPage(t, id, cardProfile) };

      const subPages: SubPage[] = cardProfile.map(({ label, profile, icons }) => ({
        label,
        generator: (t) => drawPage(t, id, profile, icons),
      }));

      return { ...pageInput, subPages };
    });

    return paginate(context, pages, { menu: true });
  }
}
