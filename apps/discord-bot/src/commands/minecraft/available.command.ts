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
  MojangPlayerArgument,
} from "@statsify/discord";
import { MAX_PLAYER_NAME_LENGTH } from "@statsify/api-client";
import { minecraftHeadAttachment } from "#lib/minecraft-head";

@Command({
  description: (t) => t("commands.available"),
  args: [new MojangPlayerArgument(true)],
})
export class AvailableCommand {
  readonly #apiService: ApiService;

  constructor(apiService: ApiService) {
    this.#apiService = apiService;
  }

  async run(context: CommandContext) {
    const name = context.option<string>("player");

    const base = new EmbedBuilder().field(
      (t) => `${t("minecraft.username")} [${name.length}/${MAX_PLAYER_NAME_LENGTH}]`,
      `\`${name}\``
    );

    const isInvalidLength = name.length > MAX_PLAYER_NAME_LENGTH;
    const invalidName = !/^\w+$/i.test(name);

    if (isInvalidLength || invalidName) {
      base.color(0xb7_6b_a3).field(
        (t) => t("stats.status"),
        (t) =>
          `\`${t(
            `embeds.available.${isInvalidLength ? "tooLong" : "invalidCharacters"}`
          )}\``
      );

      return { embeds: [base] };
    }

    const uuid = await this.#apiService.getPlayerSkinTextures(name.trim())
      .then((player) => player.uuid.replaceAll("-", ""))
      .catch(() => undefined);

    if (uuid) {
      const head = await minecraftHeadAttachment(this.#apiService, uuid);

      base
        .field((t) => t("minecraft.uuid"), `\`${uuid}\``)
        .field(
          "NameMC",
          (t) => `[\`${t("here")}\`](https://namemc.com/profile/${uuid})`
        )
        .field(
          (t) => t("stats.status"),
          (t) => `\`${t("minecraft.unavailable")}\``
        )
        .color(0xf7_c4_6c)
        .thumbnail(`attachment://${head.name}`);

      return { embeds: [base], files: [head] };
    }

    base
      .field("NameMC", (t) => `[\`${t("here")}\`](https://namemc.com/profile/${name})`)
      .field(
        (t) => t("stats.status"),
        (t) => `\`${t("minecraft.available")}*\``
      )
      .footer((t) => `*${t("embeds.available.blocked")}`)
      .color(0x00_a2_8a);

    return { embeds: [base] };
  }
}
