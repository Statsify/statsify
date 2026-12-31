/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { APIAttachment } from "discord-api-types/v10";
import {
  ApiService,
  Command,
  CommandContext,
  ErrorMessage,
  FileArgument,
  IMessage,
  LocalizeFunction,
  SubCommand,
} from "@statsify/discord";
import { type Canvas, Image } from "skia-canvas";
import { DemoProfile } from "./demo.profile.js";
import { User, UserTier } from "@statsify/schemas";
import { createCanvas, loadImage, render } from "@statsify/rendering";
import { getBackground, getLogo } from "@statsify/assets";
import { getTheme } from "#themes";
import { previewChange } from "./preview-change.js";

@Command({ description: (t) => t("commands.badge") })
export class BadgeCommand {
  readonly #apiService: ApiService;

  constructor(apiService: ApiService) {
    this.#apiService = apiService;
  }

  @SubCommand({
    description: (t) => t("commands.badge-view"),
    tier: UserTier.GOLD,
    preview: "badge.png",
  })
  view(context: CommandContext) {
    return this.#run(context, "view");
  }

  @SubCommand({
    description: (t) => t("commands.badge-set"),
    tier: UserTier.GOLD,
    preview: "badge.png",
    args: [new FileArgument("badge", true)],
    ephemeral: true,
  })
  set(context: CommandContext) {
    return this.#run(context, "set");
  }

  @SubCommand({
    description: (t) => t("commands.badge-reset"),
    tier: UserTier.GOLD,
    preview: "badge.png",
    ephemeral: true,
  })
  reset(context: CommandContext) {
    return this.#run(context, "reset");
  }

  async #run(context: CommandContext, mode: "view" | "set" | "reset"): Promise<IMessage> {
    const userId = context.getInteraction().getUserId();
    const file = context.option<APIAttachment | null>("badge");
    const user = context.getUser();
    const t = context.t();

    if (!user?.uuid) throw new ErrorMessage("verification.requiredVerification");

    switch (mode) {
      case "view": {
        const badge = await this.#apiService.getUserBadge(userId);

        if (!badge) throw new ErrorMessage("errors.unknown");

        const profile = await this.#getProfile(t, user, badge);

        return {
          content: t("config.badge.view") as string,
          files: [{ name: "badge.png", data: profile, type: "image/png" }],
        };
      }

      case "set": {
        if (!file)
          throw new ErrorMessage(
            (t) => t("errors.unknown.title"),
            (t) => t("errors.unknown.description")
          );

        const canvas = createCanvas(32, 32);
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingEnabled = false;

        if (!["image/png", "image/jpeg", "image/gif"].includes(file.content_type ?? ""))
          throw new ErrorMessage(
            (t) => t("errors.unsupportedFileType.title"),
            (t) => t("errors.unsupportedFileType.description")
          );

        const badge = await loadImage(file.url);

        const ratio = Math.min(canvas.width / badge.width, canvas.height / badge.height);
        const scaled = badge.width > 32 || badge.height > 32;

        const width = scaled ? badge.width * ratio : badge.width;
        const height = scaled ? badge.height * ratio : badge.height;

        ctx.drawImage(
          badge,
          0,
          0,
          badge.width,
          badge.height,
          (canvas.width - width) / 2,
          (canvas.height - height) / 2,
          width,
          height
        );

        const buffer = await canvas.toBuffer("png");
        const profile = await this.#getProfile(t, user, canvas);

        return previewChange(context, {
          fileName: "badge.png",
          profile,
          successMessage: (t) => t("config.badge.set"),
          onApply: () => this.#apiService.updateUserBadge(userId, buffer),
        });
      }

      case "reset": {
        const profile = await this.#getProfile(t, user);

        return previewChange(context, {
          fileName: "badge.png",
          profile,
          successMessage: (t) => t("config.badge.reset"),
          onApply: () => this.#apiService.deleteUserBadge(userId),
        });
      }
    }
  }

  async #getProfile(t: LocalizeFunction, user: User, badge?: Image | Canvas) {
    if (!user?.uuid) throw new ErrorMessage("errors.unknown");

    const [player, skin, logo, background] = await Promise.all([
      this.#apiService.getPlayer(user.uuid),
      this.#apiService.getPlayerSkin(user.uuid, user),
      getLogo(user),
      getBackground("hypixel", "overall"),
    ]);

    const canvas = render(
      <DemoProfile
        background={background}
        logo={logo}
        player={player}
        skin={skin}
        badge={badge ?? logo}
        user={user}
        message={t("config.badge.profile")}
      />,
      getTheme(user)
    );

    return canvas.toBuffer("png");
  }
}
