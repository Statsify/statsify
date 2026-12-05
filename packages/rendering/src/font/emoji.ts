/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { Image } from "skia-canvas";
import { getAssetPath } from "@statsify/assets";
import { loadImage } from "../hooks/loadImage.ts";
import { readFile } from "node:fs/promises";

const PIXEL_EMOJI_PATH = "pixel-twemoji";
export const PIXEL_EMOJI_SIZE = 18;

export interface PixelEmoji {
  atlas: Image;
  x: number;
  y: number;
}

interface MinecraftFont {
  providers: { file: string; chars: string[] }[];
}

const pixelEmojis = new Map<string, PixelEmoji>();

// Keyboards send the same emoji with or without U+FE0F
export const withoutVariationSelector = (emoji: string) => emoji.replaceAll("\uFE0F", "");

export const getPixelEmoji = (emoji: string) => pixelEmojis.get(withoutVariationSelector(emoji));

export async function loadPixelEmojis() {
  const [fontJson, remappingsJson, emojiAtlas, flagAtlas] = await Promise.all([
    readFile(getAssetPath(`${PIXEL_EMOJI_PATH}/minecraft/font/default.json`), "utf8"),
    readFile(getAssetPath(`${PIXEL_EMOJI_PATH}/emoji_remappings/lang/en_us.json`), "utf8"),
    loadImage(getAssetPath(`${PIXEL_EMOJI_PATH}/twemoji/textures/font/emoji.png`)),
    loadImage(getAssetPath(`${PIXEL_EMOJI_PATH}/twemoji/textures/font/flags.png`)),
  ]);

  const font: MinecraftFont = JSON.parse(fontJson);
  const remappings: Record<string, string> = JSON.parse(remappingsJson);

  const atlases = new Map([
    ["twemoji:font/emoji.png", emojiAtlas],
    ["twemoji:font/flags.png", flagAtlas],
  ]);

  for (const { file, chars } of font.providers) {
    const atlas = atlases.get(file);
    if (!atlas) continue;

    for (const [y, row] of chars.entries()) {
      for (const [x, char] of [...row].entries()) {
        pixelEmojis.set(char, { atlas, x: x * PIXEL_EMOJI_SIZE, y: y * PIXEL_EMOJI_SIZE });
      }
    }
  }

  // Multi-character emoji (skin tones, flags, ZWJ sequences) are drawn as one remapped character
  for (const [sequence, char] of Object.entries(remappings)) {
    const emoji = pixelEmojis.get(char);
    if (emoji) pixelEmojis.set(withoutVariationSelector(sequence), emoji);
  }

  return pixelEmojis;
}
