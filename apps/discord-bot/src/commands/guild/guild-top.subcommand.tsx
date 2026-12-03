/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ActionRowBuilder,
  ButtonBuilder,
  CommandContext,
  GuildArgument,
  IMessage,
  Interaction,
  MediaGalleryBuilder,
  SelectMenuBuilder,
  SelectMenuOptionBuilder,
  SubCommand,
  withoutControls,
} from "@statsify/discord";
import { ButtonStyle } from "discord-api-types/v10";
import { CommandListener } from "#lib/command.listener";
import {
  GUILD_TOP_PAGE_SIZE,
  GuildTopMember,
  GuildTopProfile,
  GuildTopProfileProps,
} from "./guild-top.profile.js";
import { GuildLeaderboardSubCommand } from "../leaderboards/guild-leaderboard.subcommand.js";
import { GuildQuery } from "@statsify/api-client";
import { Theme, render } from "@statsify/rendering";
import { getBackground, getLogo } from "@statsify/assets";
import { getTheme } from "#themes";

type BaseGuildTopProfileProps = Omit<GuildTopProfileProps, "page" | "members" | "title">;
type GuildTopKey = "daily" | "weekly" | "monthly" | number;

interface GuildTopPageState {
  modeIndex: number;
  page: number;
}

export class GuildTopSubCommand extends GuildLeaderboardSubCommand {
  @SubCommand({ description: (t) => t("commands.guild-top"), args: GuildArgument })
  public async top(context: CommandContext) {
    const userId = context.getInteraction().getUserId();
    const user = context.getUser();
    const t = context.t();

    const guild = await this.getGuild(context);

    const [logo, background] = await Promise.all([
      getLogo(user),
      getBackground("hypixel", "overall"),
    ]);

    const props: BaseGuildTopProfileProps = {
      guild,
      background,
      logo,
      user,
      t,
    };

    const theme = getTheme(user);

    const up = new ButtonBuilder().emoji(t("emojis:up")).style(ButtonStyle.Success);
    const down = new ButtonBuilder().emoji(t("emojis:down")).style(ButtonStyle.Danger);

    const modes: [GuildTopKey, string][] = [
      ["daily", t("stats.guild.today")],
      ["weekly", t("stats.guild.thisWeek")],
      ["monthly", t("stats.guild.thisMonth")],
      [1, t("stats.guild.yesterday")],
      [2, t("stats.guild.daysAgo", { days: t(2) })],
      [3, t("stats.guild.daysAgo", { days: t(3) })],
      [4, t("stats.guild.daysAgo", { days: t(4) })],
      [5, t("stats.guild.daysAgo", { days: t(5) })],
      [6, t("stats.guild.daysAgo", { days: t(6) })],
    ];

    const dropdown = new SelectMenuBuilder();

    for (const [index, [key, title]] of modes.entries()) {
      dropdown.option(
        new SelectMenuOptionBuilder()
          .label(title)
          .value(`${key}`)
          .default(index === 0)
      );
    }

    const components = [new ActionRowBuilder().component(dropdown)];

    const pageCount = Math.ceil(guild.members.length / GUILD_TOP_PAGE_SIZE);
    if (pageCount > 1)
      components.push(new ActionRowBuilder().component(up).component(down));

    let page = 0;
    let modeIndex = 0;
    let currentMessage: IMessage;

    const cache = new Map<string, Buffer>();
    const listener = CommandListener.getInstance();

    const changePage =
      (fn: (interaction: Interaction) => Partial<GuildTopPageState>) =>
        async (interaction: Interaction) => {
          if (user?.locale) interaction.setLocale(user.locale);

          const state = fn(interaction);

          const mode = modes[state.modeIndex ?? modeIndex];

          const message = await this.getGuildTopPageMessage(
            cache,
            props,
            mode[1],
            mode[0],
            state.page ?? page,
            theme
          );

          if (interaction.getUserId() === userId) {
            if (state.page !== undefined) page = state.page;
            if (state.modeIndex !== undefined) modeIndex = state.modeIndex;

            dropdown.activeOption(modeIndex);

            currentMessage = message;
            context.reply({ ...message, components: [...message.components, ...components] });
          } else {
            interaction.sendFollowup({ ...message, ephemeral: true });
          }
        };

    listener.addHook(
      up.getCustomId(),
      changePage(() => ({ page: page - 1 < 0 ? pageCount - 1 : page - 1 }))
    );

    listener.addHook(
      down.getCustomId(),
      changePage(() => ({ page: page + 1 > pageCount - 1 ? 0 : page + 1 }))
    );

    listener.addHook(
      dropdown.getCustomId(),
      changePage((interaction) => {
        const value = interaction.getData().values[0];
        return { modeIndex: modes.findIndex(([key]) => `${key}` === value) };
      })
    );

    setTimeout(() => {
      context.reply(withoutControls(currentMessage));
      cache.clear();

      listener.removeHook(up.getCustomId());
      listener.removeHook(down.getCustomId());
      listener.removeHook(dropdown.getCustomId());
    }, 300_000);

    const message = await this.getGuildTopPageMessage(
      cache,
      props,
      modes[modeIndex][1],
      modes[modeIndex][0],
      page,
      theme
    );

    currentMessage = message;

    return { ...message, components: [...message.components, ...components] };
  }

  protected getGuild(context: CommandContext) {
    const user = context.getUser();
    const query = context.option<string>("query");
    const type = context.option<GuildQuery>("type");

    return this.apiService.getGuild(query, type, user);
  }

  private async getGuildTopPageMessage(
    cache: Map<string, Buffer>,
    props: BaseGuildTopProfileProps,
    title: string,
    key: GuildTopKey,
    page: number,
    theme?: Theme
  ) {
    const cacheKey = `${key}-${page}`;

    let image: Buffer;

    if (cache.has(cacheKey)) {
      image = cache.get(cacheKey)!;
    } else {
      image = await this.generateGuildTopPage(props, title, key, page, theme);
      cache.set(cacheKey, image);
    }

    return {
      components: [new MediaGalleryBuilder(["guild-top.png"])],
      files: [{ name: "guild-top.png", data: image, type: "image/png" }],
      attachments: [],
    };
  }

  private async generateGuildTopPage(
    props: BaseGuildTopProfileProps,
    title: string,
    key: GuildTopKey,
    page: number,
    theme?: Theme
  ) {
    const members = props.guild.members
      .map(
        (m) =>
          ({
            name: m.displayName,
            value: typeof key === "string" ? m[key] : m.expHistory[key],
          } as GuildTopMember)
      )
      .sort((a, b) => b.value - a.value)
      .slice(page * GUILD_TOP_PAGE_SIZE, (page + 1) * GUILD_TOP_PAGE_SIZE);

    const canvas = render(
      <GuildTopProfile {...props} members={members} title={title} page={page} />,
      theme
    );

    const buffer = await canvas.toBuffer("png");

    return buffer;
  }
}
