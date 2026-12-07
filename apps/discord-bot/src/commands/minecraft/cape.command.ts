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
  ErrorMessage,
  MojangPlayerArgument,
  paginate,
} from "@statsify/discord";
import type { Image } from "skia-canvas";
import { getProfileCustomId } from "#commands/profile.route";
import { createCanvas, loadImage } from "@statsify/rendering";
import type { Skin } from "@statsify/schemas";

function getCapeFront(cape: Image) {
  const scale = 2 ** Math.ceil(Math.log2(Math.max(cape.width / 64, cape.height / 32)));
  return { x: scale, y: scale, width: 10 * scale, height: 16 * scale };
}

@Command({ description: (t) => t("commands.cape"), args: [MojangPlayerArgument] })
export class CapeCommand {
  readonly #apiService: ApiService;

  constructor(apiService: ApiService) {
    this.#apiService = apiService;
  }

  async run(context: CommandContext) {
    const user = context.getUser();

    const player = await this.#apiService.getPlayerSkinTextures(
      context.option<string>("player"),
      user
    );

    const capes = await Promise.all([
      this.#getOptifineCape(player.username),
      this.#getMojangCape(player),
    ]);

    const loaded = capes.filter((c) => !!c.image);

    if (loaded.length === 0)
      return new ErrorMessage(
        (t) => t("errors.noCape.title"),
        (t) => t("errors.noCape.description", { username: player.username })
      );

    // A click's page index counts both capes, which its first run found
    const shown = context.getInteraction().isMessageComponentInteraction() ? capes : loaded;

    const pages = shown.map(({ label, image }) => ({
      label,
      generator: () => {
        if (!image)
          throw new ErrorMessage(
            (t) => t("errors.capeNotLoaded.title"),
            (t) => t("errors.capeNotLoaded.description", { username: player.username, cape: label })
          );

        return this.#renderCape(image);
      },
    }));

    return paginate(context, pages, getProfileCustomId(context, player.uuid));
  }

  async #getOptifineCape(username: string) {
    return {
      label: "Optifine",
      image: await loadImage(`http://s.optifine.net/capes/${username}.png`).catch(() => null),
    };
  }

  async #getMojangCape(player: Skin) {
    const image = player.capeUrl ? await loadImage(player.capeUrl).catch(() => null) : null;

    return { label: "Mojang", image };
  }

  #renderCape(cape: Image) {
    const front = getCapeFront(cape);
    const canvas = createCanvas(640, 1024);
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    ctx.drawImage(
      cape,
      front.x,
      front.y,
      front.width,
      front.height,
      0,
      0,
      canvas.width,
      canvas.height
    );

    return canvas;
  }
}
