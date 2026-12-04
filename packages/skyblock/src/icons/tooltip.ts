/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { TOOLTIP_SLICE } from "../icon-key.js";
import { createCanvas } from "@statsify/rendering";
import { loadPng } from "@statsify/textures/node";
import type { Canvas, CanvasRenderingContext2D, Image } from "skia-canvas";
import type { PackStack } from "@statsify/textures";
import type { Rarity } from "#types";

interface SpriteMeta {
  gui?: {
    scaling?: {
      type: string;
      width: number;
      height: number;
      border: number | { left: number; top: number; right: number; bottom: number };
    };
  };
}

interface NineSlice {
  image: Image;
  width: number;
  height: number;
  border: { left: number; top: number; right: number; bottom: number };
}

const HYPIXEL_SPRITES = "assets/hypixel_skyblock/textures/gui/sprites/tooltip/";
const VANILLA_SPRITES = "assets/minecraft/textures/gui/sprites/tooltip/";

const SIZE = 2 * TOOLTIP_SLICE + 1;

// The game draws a tooltip's sprites 12 pixels past its text on every side.
const TEXT = TOOLTIP_SLICE - 12;

const LEGACY_BACKGROUND = "rgb(16 0 16 / 0.94)";
const LEGACY_TOP = "rgb(80 0 255 / 0.31)";
const LEGACY_BOTTOM = "rgb(40 0 127 / 0.31)";

async function loadNineSlice(stack: PackStack, sprite: string): Promise<NineSlice> {
  const path = `${sprite}.png`;
  const file = stack.get(path);
  const scaling = stack.json<SpriteMeta>(`${path}.mcmeta`)?.gui?.scaling;
  if (!file || scaling?.type !== "nine_slice") throw new Error(`${path} isn't a nine-slice sprite`);

  const { border } = scaling;
  const sides =
    typeof border === "number"
      ? { left: border, top: border, right: border, bottom: border }
      : border;
  if (Math.max(...Object.values(sides)) > TOOLTIP_SLICE)
    throw new Error(`${path}'s border is wider than ${TOOLTIP_SLICE}`);

  return {
    image: await loadPng(file),
    width: scaling.width,
    height: scaling.height,
    border: sides,
  };
}

// Tiled sprites are stretched too, as the site stretches the middle row and column.
function drawNineSlice(ctx: CanvasRenderingContext2D, { image, width, height, border }: NineSlice) {
  const scaleX = image.width / width;
  const scaleY = image.height / height;
  const columns = [
    [0, border.left, 0, border.left],
    [border.left, width - border.right, border.left, SIZE - border.right],
    [width - border.right, width, SIZE - border.right, SIZE],
  ];
  const rows = [
    [0, border.top, 0, border.top],
    [border.top, height - border.bottom, border.top, SIZE - border.bottom],
    [height - border.bottom, height, SIZE - border.bottom, SIZE],
  ];

  for (const [sx1, sx2, dx1, dx2] of columns)
    for (const [sy1, sy2, dy1, dy2] of rows)
      ctx.drawImage(
        image,
        sx1 * scaleX,
        sy1 * scaleY,
        (sx2 - sx1) * scaleX,
        (sy2 - sy1) * scaleY,
        dx1,
        dy1,
        dx2 - dx1,
        dy2 - dy1
      );
}

// 1.8's box reaches 4 pixels past the text with its corners cut, and its frame 3.
function drawLegacyTooltip(ctx: CanvasRenderingContext2D) {
  const [start, end] = [TEXT - 3, SIZE - TEXT + 3];
  ctx.fillStyle = LEGACY_BACKGROUND;
  ctx.fillRect(start, start, end - start, end - start);
  ctx.fillRect(start, start - 1, end - start, 1);
  ctx.fillRect(start, end, end - start, 1);
  ctx.fillRect(start - 1, start, 1, end - start);
  ctx.fillRect(end, start, 1, end - start);

  const gradient = ctx.createLinearGradient(0, start + 1, 0, end - 1);
  gradient.addColorStop(0, LEGACY_TOP);
  gradient.addColorStop(1, LEGACY_BOTTOM);
  ctx.fillStyle = gradient;
  ctx.fillRect(start, start + 1, 1, end - start - 2);
  ctx.fillRect(end - 1, start + 1, 1, end - start - 2);
  ctx.fillStyle = LEGACY_TOP;
  ctx.fillRect(start, start, end - start, 1);
  ctx.fillStyle = LEGACY_BOTTOM;
  ctx.fillRect(start, end - 1, end - start, 1);
}

// The background under the frame as one sprite, or 1.8's tooltip without packs.
export async function drawTooltipSprite(
  stack: PackStack | undefined,
  rarity?: Rarity
): Promise<Canvas> {
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  if (!stack) {
    drawLegacyTooltip(ctx);
    return canvas;
  }

  // The pack still calls Divine by its old name.
  const style = rarity === "DIVINE" ? "supreme" : rarity?.toLowerCase();
  const styled = style && `${HYPIXEL_SPRITES}${style}_`;
  const sprites = styled && stack.get(`${styled}frame.png`) ? styled : VANILLA_SPRITES;
  const [background, frame] = await Promise.all([
    loadNineSlice(stack, `${sprites}background`),
    loadNineSlice(stack, `${sprites}frame`),
  ]);
  drawNineSlice(ctx, background);
  drawNineSlice(ctx, frame);
  return canvas;
}
