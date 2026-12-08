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
  EmbedBuilder,
  IMessage,
  MojangPlayerArgument,
} from "@statsify/discord";
import { STATUS_COLORS } from "@statsify/logger";
import { all } from "better-all";
import { createCanvas } from "@statsify/rendering";

@Command({ description: (t) => t("commands.skin"), args: [MojangPlayerArgument] })
export class SkinCommand {
  readonly #apiService: ApiService;

  constructor(apiService: ApiService) {
    this.#apiService = apiService;
  }

  async run(context: CommandContext): Promise<IMessage> {
    const user = context.getUser();
    const tag = context.option<string>("player");

    const apiService = this.#apiService;
    const selfUuid = apiService.selfUuid(tag, user);

    const { player, skin } = await all({
      player: () => apiService.getPlayerSkinTextures(tag, user),
      async skin() {
        return apiService.getPlayerSkin(
          selfUuid ?? (await this.$.player).uuid,
          user,
          this.$.player
        );
      },
    });

    const canvas = createCanvas(skin.width, skin.height);
    canvas.getContext("2d").drawImage(skin, 0, 0);

    const embed = new EmbedBuilder()
      .field((t) => t("minecraft.username"), `\`${player.username}\``)
      .color(STATUS_COLORS.info)
      .image("attachment://skin.png");

    const buffer = await canvas.toBuffer("png");

    return {
      embeds: [embed],
      files: [{ data: buffer, name: "skin.png", type: "image/png" }],
    };
  }
}
