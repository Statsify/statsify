/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import _positions from "../../positions.json" with { type: "json" };
import { type CanvasRenderingContext2D, FontLibrary } from "skia-canvas";
import {
  PIXEL_EMOJI_SIZE,
  type PixelEmoji,
  loadPixelEmojis,
  withoutVariationSelector,
} from "./emoji.ts";
import type { TextNode } from "./tokens.ts";
import { createCanvas } from "../canvas.ts";
import { join } from "node:path";
import { readdirSync } from "node:fs";

export interface Font {
  family: string;
  gradient: boolean;
}

export const DEFAULT_FONT: Font = { family: "Minecraft", gradient: false };

const FONTS_PATH = join(import.meta.dirname, "../../fonts");

const positions: string[][] = _positions;
const ASCII = new Set(
  positions.flat().map((hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
);

const RIGHT_TO_LEFT = /[\p{Script=Arabic}\p{Script=Hebrew}]/u;
const LETTER = /\p{L}/u;
const RIGHT_TO_LEFT_MARK = "\u200F";
const TRAILING_SPACES = / *$/;

const GRADIENT_TOP = "rgb(255 255 255 / 0.85)";
const GRADIENT_BOTTOM = "rgb(0 0 0 / 0.60)";

// FPack's 16px textures shade texel rows 0-3 and 11-15, in game pixels from the cell's top.
const GRADIENT_BANDS = [
  { top: 0, bottom: 2, overlay: GRADIENT_TOP },
  { top: 5.5, bottom: 8, overlay: GRADIENT_BOTTOM },
];

const EMOJI = /\p{RGI_Emoji}/gv;
const EMOJI_HEIGHT = 9;
const EMOJI_ASCENT = 8;

const measureContext = createCanvas().getContext("2d");
const textEmojis = new Map<string, PixelEmoji>();

interface Part {
  text: string;
  ascii: boolean;
  emoji?: PixelEmoji;
}

interface Run extends Part {
  node: TextNode;
  width: number;
}

export async function loadFonts() {
  for (const pack of readdirSync(FONTS_PATH)) {
    const folder = join(FONTS_PATH, pack);
    FontLibrary.use(readdirSync(folder).map((file) => join(folder, file)));
  }

  // The Minecraft font goes first, and it has no glyph above U+FFFF.
  for (const [key, emoji] of await loadPixelEmojis()) {
    if (key.length > 1 || !hasMinecraftGlyph(key)) textEmojis.set(key, emoji);
  }
}

function hasMinecraftGlyph(character: string) {
  measureContext.font = `16px "${DEFAULT_FONT.family}"`;
  const { width, lines } = measureContext.measureText(character);
  return width > 0 && lines[0].runs[0].family === DEFAULT_FONT.family;
}

export function measureText(nodes: TextNode[]): { width: number; height: number } {
  if (nodes.length === 0) return { width: 0, height: 0 };

  let width = 0;
  for (const run of measureRuns(measureContext, nodes, DEFAULT_FONT.family)) width += run.width;

  return { width, height: Math.max(...nodes.map((node) => node.size)) * 10 };
}

export function fillText(
  ctx: CanvasRenderingContext2D,
  nodes: TextNode[],
  x: number,
  y: number,
  { family, gradient }: Font
) {
  const largestSize = Math.max(...nodes.map((node) => node.size));
  let cursor = x;

  for (const run of measureRuns(ctx, nodes, family)) {
    const { size } = run.node;
    const left = Math.round(cursor);
    const top = Math.round(y + size + (largestSize - size) * 5);

    for (const shadow of [true, false]) fillRun(ctx, run, left, top, shadow, gradient);

    cursor += run.width;
  }
}

function* measureRuns(
  ctx: CanvasRenderingContext2D,
  nodes: TextNode[],
  family: string
): Generator<Run> {
  for (const node of nodes) {
    const { bold, italic, size } = node;
    ctx.font = `${italic ? "italic " : ""}${bold ? "bold " : ""}${size * 16}px "${family}"`;

    for (const part of split(node.text)) {
      const width = part.emoji ? (EMOJI_HEIGHT + 1) * size : ctx.measureText(part.text).width;
      yield { ...part, node, width };
    }
  }
}

function split(text: string) {
  const parts: Part[] = [];
  let start = 0;

  for (const { 0: match, index } of text.matchAll(EMOJI)) {
    const emoji = textEmojis.get(withoutVariationSelector(match));
    if (!emoji) continue;

    parts.push(...splitByAscii(text.slice(start, index)), { text: match, ascii: false, emoji });
    start = index + match.length;
  }

  parts.push(...splitByAscii(text.slice(start)));
  return parts;
}

// A right-to-left sentence has to reach the shaper whole, digits and punctuation included.
function splitByAscii(text: string) {
  const parts: (Part & { rightToLeft: boolean })[] = [];

  for (const character of text) {
    const ascii = ASCII.has(character);
    const rightToLeft = RIGHT_TO_LEFT.test(character);
    const part = parts.at(-1);

    if (
      part &&
      (part.ascii === ascii || character === " " || (part.rightToLeft && !LETTER.test(character)))
    ) {
      part.text += character;
      part.rightToLeft ||= rightToLeft;
    } else {
      parts.push({ text: character, ascii, rightToLeft });
    }
  }

  return parts.map((part) =>
    part.rightToLeft
      ? { ...part, text: part.text.replace(TRAILING_SPACES, `${RIGHT_TO_LEFT_MARK}$&`) }
      : part
  );
}

function fillRun(
  ctx: CanvasRenderingContext2D,
  { node, text, ascii, emoji, width }: Run,
  x: number,
  top: number,
  shadow: boolean,
  gradient: boolean
) {
  const { color, size, underline, strikethrough } = node;
  const lineOffset = shadow ? size : 0;
  const glyphOffset = shadow && !ascii ? size / 2 : lineOffset;
  const glyphX = x + glyphOffset;
  const glyphTop = top + glyphOffset;
  const baseline = glyphTop + 7 * size;

  const shadowFilter = gradient ? "brightness(15%)" : "brightness(25%)";
  ctx.filter = shadow ? shadowFilter : "none";

  if (emoji) {
    const height = EMOJI_HEIGHT * size;
    ctx.drawImage(
      emoji.atlas,
      emoji.x,
      emoji.y,
      PIXEL_EMOJI_SIZE,
      PIXEL_EMOJI_SIZE,
      glyphX,
      baseline - EMOJI_ASCENT * size,
      height,
      height
    );
  } else {
    ctx.fillStyle = color;
    ctx.fillText(text, glyphX, baseline);
  }

  if (gradient && !emoji) {
    for (const band of GRADIENT_BANDS) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, glyphTop + band.top * size, ctx.canvas.width, (band.bottom - band.top) * size);
      ctx.clip();
      ctx.globalCompositeOperation = "soft-light";
      ctx.fillStyle = band.overlay;
      ctx.fillText(text, glyphX, baseline);
      ctx.restore();
    }
  }

  const lineX = x + lineOffset;
  const lineTop = top + lineOffset;

  if (underline) {
    ctx.fillStyle = color;
    ctx.fillRect(lineX - size, lineTop + 8 * size, width + size, size);

    if (gradient) {
      ctx.globalCompositeOperation = "soft-light";
      ctx.fillStyle = GRADIENT_BOTTOM;
      ctx.fillRect(lineX - size, lineTop + 8 * size, width + size, size);
      ctx.globalCompositeOperation = "source-over";
    }
  }

  if (strikethrough) {
    ctx.fillStyle = color;
    ctx.fillRect(lineX, lineTop + 3 * size, width, size);
  }
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  const partTexts = (text: string) => splitByAscii(text).map((part) => part.text);

  suite("splitByAscii", () => {
    it("should keep digits, spaces and punctuation in a right-to-left run", () => {
      expect(partTexts("שלום 123 עולם")).toEqual([`שלום 123 עולם${RIGHT_TO_LEFT_MARK}`]);
      expect(partTexts("مرحبا، 2,450!")).toEqual([`مرحبا، 2,450!${RIGHT_TO_LEFT_MARK}`]);
    });

    it("should split latin letters out of a right-to-left run", () => {
      expect(partTexts("שלום 12 abc")).toEqual([`שלום 12${RIGHT_TO_LEFT_MARK} `, "abc"]);
    });

    it("should split digits from other symbols", () => {
      expect(partTexts("[2,450✫] ❤")).toEqual(["[2,450", "✫", "] ", "❤"]);
    });
  });
}
