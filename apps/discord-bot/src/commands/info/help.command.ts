/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ActionRowBuilder,
  Command,
  ContainerBuilder,
  type IMessage,
  SectionBuilder,
  SeparatorBuilder,
  TextDisplayBuilder,
  ThumbnailBuilder,
  linkButton,
} from "@statsify/discord";
import { STATUS_COLORS } from "@statsify/logger";
import { UserLogo } from "@statsify/schemas";
import { getLogoPath } from "@statsify/assets";
import { readFile } from "node:fs/promises";

@Command({ description: (t) => t("commands.help") })
export class HelpCommand {
  async run(): Promise<IMessage> {
    const container = new ContainerBuilder([
      new SectionBuilder(
        [(t) => `## ${t("embeds.help.title")}`, (t) => t("embeds.help.description")],
        new ThumbnailBuilder("logo.png")
      ),
      new SeparatorBuilder(),
      new TextDisplayBuilder((t) =>
        [
          [t("embeds.help.games.title"), t("embeds.help.games.description")],
          [t("embeds.help.leaderboards.title"), t("embeds.help.leaderboards.description")],
          [t("embeds.help.session.title"), t("embeds.help.session.description")],
          [t("embeds.help.minecraft.title"), t("embeds.help.minecraft.description")],
        ]
          .map(([title, description]) => `**${title}**\n${description}`)
          .join("\n\n")
      ),
      new ActionRowBuilder([linkButton("discord"), linkButton("invite"), linkButton("premium")]),
    ]).accentColor(STATUS_COLORS.info);

    const logo = await readFile(getLogoPath(UserLogo.DEFAULT, 64));

    return {
      components: [container],
      files: [{ name: "logo.png", data: logo, type: "image/png" }],
    };
  }
}
