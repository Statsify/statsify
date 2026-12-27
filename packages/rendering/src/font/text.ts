/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import _positions from "../../positions.json" with { type: "json" };
import bidiFactory from "bidi-js";
import { type CanvasRenderingContext2D, FontLibrary } from "skia-canvas";
import {
  PIXEL_EMOJI_SIZE,
  type PixelEmoji,
  loadPixelEmojis,
  withoutVariationSelector,
} from "./emoji.ts";
import { type TextNode, lex } from "./tokens.ts";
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
const SURROGATE = /[\uD800-\uDFFF]/g;
const NEUTRAL = "\uFFFC";

// bidi-js's CommonJS build exports the function its types put on `default`.
const bidi = (bidiFactory as unknown as typeof bidiFactory.default)();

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

  // The Minecraft font has no glyph above U+FFFF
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

  ctx.textAlign = "left";

  for (const run of measureRuns(ctx, nodes, family)) {
    const { size } = run.node;
    const left = Math.round(cursor);
    const top = Math.round(y + size + (largestSize - size) * 5);

    const glyphShadow = run.ascii ? size : size / 2;

    ctx.filter = gradient ? "brightness(15%)" : "brightness(25%)";
    fillGlyphs(ctx, run, left + glyphShadow, top + glyphShadow, gradient);
    fillLines(ctx, run, left + size, top + size, gradient);

    ctx.filter = "none";
    fillGlyphs(ctx, run, left, top, gradient);
    fillLines(ctx, run, left, top, gradient);

    cursor += run.width;
  }
}

function* measureRuns(
  ctx: CanvasRenderingContext2D,
  nodes: TextNode[],
  family: string
): Generator<Run> {
  for (const part of splitIntoParts(nodes)) {
    const { bold, italic, size } = part.node;

    if (part.emoji) {
      yield { ...part, width: (EMOJI_HEIGHT + 1) * size };
      continue;
    }

    ctx.font = `${italic ? "italic " : ""}${bold ? "bold " : ""}${size * 16}px "${family}"`;
    ctx.direction = part.rightToLeft ? "rtl" : "ltr";

    const text = part.ascii ? part.text : removeMissingGlyphs(ctx, part.text, family);

    if (!text) continue;

    yield { ...part, text, width: ctx.measureText(text).width };
  }
}

// Skia draws a character the font lacks with a system font, at twice the text's height.
function removeMissingGlyphs(ctx: CanvasRenderingContext2D, text: string, family: string) {
  const isInFont = (part: string) => {
    const { lines } = ctx.measureText(part);
    return lines.every(({ runs }) => runs.every((run) => run.family === family));
  };

  return isInFont(text) ? text : [...text].filter(isInFont).join("");
}

function splitIntoParts(nodes: TextNode[]) {
  return splitByDirection(nodes).flatMap(({ node, text, rightToLeft }) => {
    const parts = splitByEmoji(text).map((part) => ({ ...part, node, rightToLeft }));
    return rightToLeft ? parts.toReversed() : parts;
  });
}

function splitByDirection(nodes: TextNode[]) {
  const text = nodes.map((node) => node.text).join("");

  if (!RIGHT_TO_LEFT.test(text)) {
    return nodes.map((node) => ({ node, text: node.text, rightToLeft: false }));
  }

  const nodeAtIndex = nodes.flatMap((node) => Array.from({ length: node.text.length }, () => node));

  // bidi-js reads each half of a surrogate pair as a left-to-right letter.
  const embedding = bidi.getEmbeddingLevels(text.replaceAll(SURROGATE, NEUTRAL));
  const start = text.length - text.trimStart().length;
  const end = text.trimEnd().length - 1;
  const parts: { node: TextNode; text: string; level: number; rightToLeft: boolean }[] = [];

  for (const index of bidi.getReorderedIndices(text, embedding, start, end)) {
    const node = nodeAtIndex[index];
    const level = embedding.levels[index];
    const part = parts.at(-1);

    if (part && part.node === node && part.level === level) {
      part.text = part.rightToLeft ? text[index] + part.text : part.text + text[index];
    } else {
      parts.push({ node, text: text[index], level, rightToLeft: level % 2 === 1 });
    }
  }

  return parts;
}

function splitByEmoji(text: string) {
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

function splitByAscii(text: string) {
  const parts: Part[] = [];

  for (const character of text) {
    const ascii = ASCII.has(character);
    const part = parts.at(-1);

    if (part && (part.ascii === ascii || character === " ")) part.text += character;
    else parts.push({ text: character, ascii });
  }

  return parts;
}

function fillGlyphs(
  ctx: CanvasRenderingContext2D,
  { node: { color, size }, text, emoji }: Run,
  x: number,
  top: number,
  gradient: boolean
) {
  const baseline = top + 7 * size;

  if (emoji) {
    const height = EMOJI_HEIGHT * size;
    ctx.drawImage(
      emoji.atlas,
      emoji.x,
      emoji.y,
      PIXEL_EMOJI_SIZE,
      PIXEL_EMOJI_SIZE,
      x,
      baseline - EMOJI_ASCENT * size,
      height,
      height
    );

    return;
  }

  ctx.fillStyle = color;
  ctx.fillText(text, x, baseline);

  if (!gradient) return;

  for (const band of GRADIENT_BANDS) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top + band.top * size, ctx.canvas.width, (band.bottom - band.top) * size);
    ctx.clip();
    ctx.globalCompositeOperation = "soft-light";
    ctx.fillStyle = band.overlay;
    ctx.fillText(text, x, baseline);
    ctx.restore();
  }
}

function fillLines(
  ctx: CanvasRenderingContext2D,
  { node: { color, size, underline, strikethrough }, width }: Run,
  x: number,
  top: number,
  gradient: boolean
) {
  if (underline) {
    ctx.fillStyle = color;
    ctx.fillRect(x - size, top + 8 * size, width + size, size);

    if (gradient) {
      ctx.globalCompositeOperation = "soft-light";
      ctx.fillStyle = GRADIENT_BOTTOM;
      ctx.fillRect(x - size, top + 8 * size, width + size, size);
      ctx.globalCompositeOperation = "source-over";
    }
  }

  if (strikethrough) {
    ctx.fillStyle = color;
    ctx.fillRect(x, top + 3 * size, width, size);
  }
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  const partTexts = (text: string) => splitIntoParts(lex(text)).map((part) => part.text);

  suite("splitIntoParts", () => {
    it("should order right-to-left text from its last word to its first", () => {
      expect(partTexts("שלום 123 עולם")).toEqual(["עולם", " ", "123", "שלום "]);
      expect(partTexts("hello שלום abc")).toEqual(["hello ", "שלום", " abc"]);
      expect(partTexts("a שלום 🔥 עולם")).toEqual(["a ", "שלום 🔥 עולם"]);
    });

    it("should keep brackets and quotes around right-to-left text", () => {
      expect(partTexts("[שלום]")).toEqual(["]", "שלום", "["]);
      expect(partTexts('"שלום"')).toEqual(['"', "שלום", '"']);
      expect(partTexts("a (שלום)")).toEqual(["a (", "שלום", ")"]);
    });

    it("should order right-to-left text across color codes", () => {
      expect(partTexts("§cשלום §aלכל §bהעולם")).toEqual(["העולם", "לכל ", "שלום "]);
      expect(partTexts("§fשלום (§aעולם§f)")).toEqual([")", "עולם", "(", "שלום "]);
      expect(partTexts("§fשלום 12/§a40")).toEqual(["12/", "40", "שלום "]);
    });

    it("should leave the spaces at both ends in place", () => {
      expect(partTexts(" שלום a ")).toEqual([" ", "a", "שלום ", " "]);
    });

    it("should split digits from other symbols", () => {
      expect(partTexts("[2,450✫] ❤")).toEqual(["[2,450", "✫", "] ", "❤"]);
    });
  });
}
