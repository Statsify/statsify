/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { APIAttachment, FormattingPatterns } from "discord-api-types/v10";
import {
  ApiService,
  Command,
  CommandContext,
  ErrorMessage,
  FileArgument,
  IMessage,
  LocalizeFunction,
  SubCommand,
  TextArgument,
} from "@statsify/discord";
import { type Canvas, Image } from "skia-canvas";
import { DemoProfile } from "./demo.profile.js";
import { User, UserTier } from "@statsify/schemas";
import {
  PIXEL_EMOJI_SIZE,
  createCanvas,
  downloadImage,
  getPixelEmoji,
  loadImage,
  render,
} from "@statsify/rendering";
import { getBackground, getLogo } from "@statsify/assets";
import { getTheme } from "#themes";

const BADGE_SIZE = 32;
const PIXEL_EMOJI_BADGE_SIZE = 2 * PIXEL_EMOJI_SIZE;
const BADGE_IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];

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
    description: (t) => t("commands.badge-image"),
    tier: UserTier.GOLD,
    preview: "badge.png",
    args: [new FileArgument("badge", true)],
  })
  async image(context: CommandContext) {
    const user = context.getUser();
    const file = context.option<APIAttachment>("badge");

    if (!user?.uuid) throw new ErrorMessage("verification.requiredVerification");

    if (!BADGE_IMAGE_TYPES.includes(file.content_type ?? ""))
      throw new ErrorMessage("errors.unsupportedFileType");

    const buffer = await downloadImage(file.url);
    const image = await loadImage(buffer).catch(() => {
      throw new ErrorMessage("errors.unsupportedFileType");
    });

    const badge = this.#fitBadge(image);
    const { data } = badge.getContext("2d").getImageData(0, 0, badge.width, badge.height);

    // skia-canvas loads a file cut off before its pixel data as a blank image
    if (data.every((value) => value === 0)) throw new ErrorMessage("errors.unsupportedFileType");

    return this.#setBadge(context, user, badge);
  }

  @SubCommand({
    description: (t) => t("commands.badge-emoji"),
    tier: UserTier.GOLD,
    preview: "badge.png",
    args: [new TextArgument("emoji", (t) => t("arguments.emoji"))],
  })
  async emoji(context: CommandContext) {
    const user = context.getUser();
    const emoji = context.option<string>("emoji").trim();

    if (!user?.uuid) throw new ErrorMessage("verification.requiredVerification");

    const customEmojiId = FormattingPatterns.Emoji.exec(emoji)?.groups?.id;

    if (customEmojiId) {
      const badge = await this.#getCustomEmojiBadge(customEmojiId);
      return this.#setBadge(context, user, badge);
    }

    const badge = this.#getPixelEmojiBadge(emoji);

    return this.#setBadge(context, user, badge);
  }

  @SubCommand({
    description: (t) => t("commands.badge-reset"),
    tier: UserTier.GOLD,
    preview: "badge.png",
  })
  reset(context: CommandContext) {
    return this.#run(context, "reset");
  }

  async #run(context: CommandContext, mode: "view" | "reset"): Promise<IMessage> {
    const userId = context.getInteraction().getUserId();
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

      case "reset": {
        await this.#apiService.deleteUserBadge(userId);
        const badge = await this.#apiService.getUserBadge(userId);

        const profile = await this.#getProfile(t, user, badge);

        return {
          content: t("config.badge.reset") as string,
          files: [{ name: "badge.png", data: profile, type: "image/png" }],
        };
      }
    }
  }

  async #setBadge(context: CommandContext, user: User, badge: Canvas): Promise<IMessage> {
    const userId = context.getInteraction().getUserId();
    const t = context.t();

    await this.#apiService.updateUserBadge(userId, await badge.toBuffer("png"));
    const profile = await this.#getProfile(t, user, badge);

    return {
      content: t("config.badge.set") as string,
      files: [{ name: "badge.png", data: profile, type: "image/png" }],
    };
  }

  async #getCustomEmojiBadge(id: string) {
    const buffer = await downloadImage(
      `https://cdn.discordapp.com/emojis/${id}.png?size=${BADGE_SIZE}`
    ).catch((error) => {
      if (error.cause === 404) throw new ErrorMessage("errors.invalidBadgeEmoji");
      throw error;
    });

    const image = await loadImage(buffer).catch(() => {
      throw new ErrorMessage("errors.invalidBadgeEmoji");
    });

    return this.#fitBadge(image);
  }

  #getPixelEmojiBadge(input: string) {
    const emoji = getPixelEmoji(input);

    if (!emoji) throw new ErrorMessage("errors.invalidBadgeEmoji");

    const canvas = createCanvas(PIXEL_EMOJI_BADGE_SIZE, PIXEL_EMOJI_BADGE_SIZE);
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    ctx.drawImage(
      emoji.atlas,
      emoji.x,
      emoji.y,
      PIXEL_EMOJI_SIZE,
      PIXEL_EMOJI_SIZE,
      0,
      0,
      canvas.width,
      canvas.height
    );

    return canvas;
  }

  #fitBadge(image: Image) {
    const canvas = createCanvas(BADGE_SIZE, BADGE_SIZE);
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    const ratio = Math.min(canvas.width / image.width, canvas.height / image.height);
    const scaled = image.width > BADGE_SIZE || image.height > BADGE_SIZE;

    const width = scaled ? image.width * ratio : image.width;
    const height = scaled ? image.height * ratio : image.height;

    ctx.drawImage(
      image,
      0,
      0,
      image.width,
      image.height,
      (canvas.width - width) / 2,
      (canvas.height - height) / 2,
      width,
      height
    );

    return canvas;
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
        badge={badge}
        user={user}
        message={t("config.badge.profile")}
      />,
      getTheme(user)
    );

    return canvas.toBuffer("png");
  }
}
