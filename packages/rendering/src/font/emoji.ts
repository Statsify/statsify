/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type CanvasRenderingContext2D, Image } from "skia-canvas";
import { getAssetPath } from "@statsify/assets";
import { readFileSync } from "node:fs";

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

export const withoutVariationSelector = (emoji: string) => emoji.replaceAll("\uFE0F", "");

export const getPixelEmoji = (emoji: string) => pixelEmojis.get(withoutVariationSelector(emoji));

const readPackFile = (path: string) => readFileSync(getAssetPath(`${PIXEL_EMOJI_PATH}/${path}`));

export function loadPixelEmojis() {
  const font: MinecraftFont = JSON.parse(readPackFile("minecraft/font/default.json").toString());
  const remappings: Record<string, string> = JSON.parse(
    readPackFile("emoji_remappings/lang/en_us.json").toString()
  );

  const atlases = new Map([
    ["twemoji:font/emoji.png", new Image(readPackFile("twemoji/textures/font/emoji.png"))],
    ["twemoji:font/flags.png", new Image(readPackFile("twemoji/textures/font/flags.png"))],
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

  for (const [sequence, char] of Object.entries(remappings)) {
    const emoji = pixelEmojis.get(char);
    if (emoji) pixelEmojis.set(withoutVariationSelector(sequence), emoji);
  }

  return pixelEmojis;
}

export function drawPixelEmoji(
  ctx: CanvasRenderingContext2D,
  { atlas, x, y }: PixelEmoji,
  left: number,
  top: number,
  size: number
) {
  ctx.drawImage(atlas, x, y, PIXEL_EMOJI_SIZE, PIXEL_EMOJI_SIZE, left, top, size, size);
}
