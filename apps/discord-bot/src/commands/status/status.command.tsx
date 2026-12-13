/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ApiService, Command, CommandContext, IMessage, PlayerArgument } from "@statsify/discord";
import { StatusProfile } from "./status.profile.js";
import { all } from "better-all";
import { getAllGameIcons, getBackground, getLogo } from "@statsify/assets";
import { getTheme } from "#themes";
import { mapGameIdToBackground } from "#constants";
import { render } from "@statsify/rendering";

@Command({
  description: (t) => t("commands.status"),
  args: [PlayerArgument],
  cooldown: 10,
})
export class StatusCommand {
  readonly #apiService: ApiService;

  constructor(apiService: ApiService) {
    this.#apiService = apiService;
  }

  async run(context: CommandContext): Promise<IMessage> {
    const t = context.t();
    const user = context.getUser();
    const tag = context.option<string>("player");

    const apiService = this.#apiService;
    const { status, logo, skin, badge, background, gameIcons } = await all({
      status: () => apiService.getStatus(tag, user),
      async uuid() {
        return apiService.selfUuid(tag, user) ?? (await this.$.status).uuid;
      },
      logo: () => getLogo(user),
      async skin() {
        return apiService.getPlayerSkin(await this.$.uuid, user, this.$.status);
      },
      async badge() {
        return apiService.getUserBadge(await this.$.uuid);
      },
      async background() {
        return getBackground(...mapGameIdToBackground((await this.$.status).game.id ?? "LIMBO"));
      },
      gameIcons: () => getAllGameIcons(),
    });

    const canvas = render(
      <StatusProfile
        status={status}
        gameIcons={gameIcons}
        skin={skin}
        logo={logo}
        badge={badge}
        background={background}
        t={t}
        user={user}
      />,
      getTheme(user)
    );

    const buffer = await canvas.toBuffer("png");

    return {
      files: [{ name: "status.png", data: buffer, type: "image/png" }],
    };
  }
}
