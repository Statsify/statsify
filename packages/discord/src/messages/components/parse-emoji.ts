/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type APIMessageComponentEmoji, FormattingPatterns } from "discord-api-types/v10";
import { LocalizationString, LocalizeFunction, translateField } from "../localize.js";

export function parseEmoji(
  emote: LocalizationString,
  locale: LocalizeFunction
): APIMessageComponentEmoji {
  const emoji = translateField(locale, emote);
  const custom = FormattingPatterns.Emoji.exec(emoji)?.groups;

  if (!custom) return { name: emoji, animated: false };

  return { name: custom.name, animated: custom.animated === "a", id: custom.id };
}
