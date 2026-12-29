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

const measureContext = createCanvas().getContext("2d");
measureContext.fontSmoothing = false;

interface Run {
  node: TextNode;
  text: string;
  ascii: boolean;
  width: number;
}

export function loadFonts() {
  for (const pack of readdirSync(FONTS_PATH)) {
    const folder = join(FONTS_PATH, pack);
    FontLibrary.use(readdirSync(folder).map((file) => join(folder, file)));
  }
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
  asciiFamily: string
): Generator<Run> {
  for (const { node, text: partText, ascii, rightToLeft } of splitIntoParts(nodes)) {
    const { bold, italic, size } = node;
    const family = ascii ? asciiFamily : DEFAULT_FONT.family;
    ctx.font = `${italic ? "italic " : ""}${bold ? "bold " : ""}${size * 16}px "${family}"`;
    ctx.direction = rightToLeft ? "rtl" : "ltr";

    const text = ascii ? partText : removeMissingGlyphs(ctx, partText);

    if (!text) continue;

    yield { node, text, ascii, width: ctx.measureText(text).width };
  }
}

// Skia draws a character the font lacks with a system font, at twice the text's height.
function removeMissingGlyphs(ctx: CanvasRenderingContext2D, text: string) {
  const isInFont = (part: string) => {
    const { lines } = ctx.measureText(part);
    return lines.every(({ runs }) => runs.every((run) => run.family === DEFAULT_FONT.family));
  };

  return isInFont(text) ? text : [...text].filter(isInFont).join("");
}

function splitIntoParts(nodes: TextNode[]) {
  return splitByDirection(nodes).flatMap(({ node, text, rightToLeft }) => {
    const parts = splitByAscii(text).map((part) => ({ ...part, node, rightToLeft }));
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

function splitByAscii(text: string) {
  const parts: { text: string; ascii: boolean }[] = [];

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
  { node: { color, size }, text }: Run,
  x: number,
  top: number,
  gradient: boolean
) {
  const baseline = top + 7 * size;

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
