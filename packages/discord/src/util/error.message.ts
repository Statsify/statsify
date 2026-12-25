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
  EmbedBuilder,
  IMessage,
  LocalizationString,
  Message,
  getLocalizeFunction,
  translateField,
} from "#messages";
import { STATUS_COLORS } from "@statsify/logger";
import { getLogoPath } from "@statsify/assets";
import { readFileSync } from "node:fs";
import type { InteractionAttachment } from "#interaction";

// "cimode" isn't a missing language: i18next returns each key untranslated in it
const LOCALE_KEYS = getLocalizeFunction("cimode");

interface ErrorMessageOptions {
  color?: number;
  buttons?: ButtonBuilder[];
  thumbnail?: InteractionAttachment;
  image?: InteractionAttachment;
}

export class ErrorMessage extends Message {
  constructor(localizationKey: string);
  constructor(
    title: LocalizationString,
    description: LocalizationString,
    options?: ErrorMessageOptions
  );
  constructor(
    titleOrKey: LocalizationString,
    description?: LocalizationString,
    { image, thumbnail, buttons = [], color = STATUS_COLORS.error }: ErrorMessageOptions = {}
  ) {
    const title: LocalizationString = description ? titleOrKey : (t) => t(`${titleOrKey}.title`);
    const embed = new EmbedBuilder().color(color).title(title);

    if (description) {
      embed.description(description);
    } else {
      embed.description((t) => t(`${titleOrKey}.description`));
    }

    const data: IMessage = { embeds: [embed], reason: translateField(LOCALE_KEYS, title) };

    if (buttons.length > 0) data.components = [new ActionRowBuilder(buttons)];

    if (image) {
      data.files = [image];
    } else if (thumbnail) {
      data.files = [thumbnail];
    } else {
      const errorIcon = readFileSync(getLogoPath("error", 52));
      data.files = [{ name: "error.png", data: errorIcon, type: "image/png" }];
    }

    embed.thumbnail(`attachment://${data.files[0].name}`);

    super(data);
  }
}
