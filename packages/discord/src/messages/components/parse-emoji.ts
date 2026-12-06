/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type APIMessageComponentEmoji, FormattingPatterns } from "discord-api-types/v10";
import { LocalizationString, LocalizeFunction, translateField } from "../localize.js";

const CUSTOM_EMOJI = new RegExp(`^${FormattingPatterns.Emoji.source}$`);

export function parseEmoji(
  emote: LocalizationString,
  locale: LocalizeFunction
): APIMessageComponentEmoji {
  const emoji = translateField(locale, emote);
  const custom = CUSTOM_EMOJI.exec(emoji)?.groups;

  if (!custom) return { name: emoji, animated: false };

  return { name: custom.name, animated: custom.animated === "a", id: custom.id };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;
  const { getLocalizeFunction } = await import("../localize.js");

  const locale = getLocalizeFunction("en-US");

  suite("parseEmoji", () => {
    it("should parse a static custom emoji", () => {
      expect(parseEmoji("<:diamond:123456789012345678>", locale)).toEqual({
        name: "diamond",
        animated: false,
        id: "123456789012345678",
      });
    });

    it("should parse an animated custom emoji", () => {
      expect(parseEmoji("<a:spin:123456789012345678>", locale)).toEqual({
        name: "spin",
        animated: true,
        id: "123456789012345678",
      });
    });

    it("should keep a unicode emoji as its name", () => {
      expect(parseEmoji("💎", locale)).toEqual({ name: "💎", animated: false });
    });
  });
}
