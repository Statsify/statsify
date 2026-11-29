/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Canvas, loadImage } from "skia-canvas";
import type { CanvasBackend } from "./core/canvas.js";
import type { Image } from "skia-canvas";

// skia-canvas has the same 2D API as OffscreenCanvas, but not its DOM types
const toOffscreenCanvas = (canvas: Canvas) =>
  canvas as unknown as OffscreenCanvas;

export function canvasFromImage(image: Image) {
  const canvas = new Canvas(image.width, image.height);
  canvas.getContext("2d").drawImage(image, 0, 0);
  return toOffscreenCanvas(canvas);
}

// The game draws a PNG's raw values, but skia-canvas applies its gamma
const COLOR_CHUNKS = new Set(["gAMA", "cHRM", "sRGB", "iCCP"]);

function withoutColorChunks(png: Buffer) {
  const kept = [png.subarray(0, 8)];
  for (let at = 8; at < png.length; ) {
    const end = at + 12 + png.readUInt32BE(at);
    if (!COLOR_CHUNKS.has(png.toString("latin1", at + 4, at + 8)))
      kept.push(png.subarray(at, end));
    at = end;
  }

  return Buffer.concat(kept);
}

export function loadPng(file: Uint8Array) {
  const png = Buffer.from(file.buffer, file.byteOffset, file.byteLength);
  return loadImage(withoutColorChunks(png));
}

export const skiaCanvas: CanvasBackend = {
  createCanvas: (width, height) => toOffscreenCanvas(new Canvas(width, height)),
  async decodePng(file) {
    return canvasFromImage(await loadPng(file));
  },
};
