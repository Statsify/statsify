/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import _positions from "../../positions.json" with { type: "json" };
import _sizes from "../../sizes.json" with { type: "json" };
import {
  type CanvasRenderingContext2D,
  type Image,
  ImageData,
} from "skia-canvas";
import { type TextNode, type Token, tokens } from "./tokens.js";
import { join } from "node:path";
import { loadImage } from "#hooks";
import { readdir } from "node:fs/promises";
import type { Fill } from "#jsx";

const sizes: Sizes = _sizes;
const positions: string[][] = _positions;

const GRADIENT_TOP_OVERLAY = "rgb(255 255 255 / 0.85)";
const GRADIENT_BOTTOM_OVERLAY = "rgb(0 0 0 / 0.60)";

type CharacterSizes = Record<string, { start?: number; width?: number }>;

interface Sizes {
  ascii: CharacterSizes;
  unicode: CharacterSizes;
}

// Runs are flat x, y, length triples because an object per run would take
// over 100 MB per font once every glyph is loaded.
const addGlyphRuns = (
  runs: number[],
  page: ImageData,
  left: number,
  top: number,
  width: number,
  height: number
) => {
  const isOpaque = (x: number, y: number) =>
    page.data[((top + y) * page.width + left + x) * 4 + 3] !== 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!isOpaque(x, y)) continue;

      const start = x;
      while (x < width && isOpaque(x, y)) x++;

      runs.push(start, y, x - start);
    }
  }
};

interface Glyph {
  width: number;
  runs: Uint8Array;
}

type GlyphSet = "ascii" | "unicode";

interface Page {
  image: Image;
  characters: string[];
}

const getPageId = (upperUnicode: string) =>
  upperUnicode in sizes.ascii ? "ascii" : upperUnicode.slice(0, 2).toLowerCase();

export class FontRenderer {
  private glyphs: Record<GlyphSet, Map<string, Glyph>>;
  private scales: Record<GlyphSet, number>;
  private unreadPages: Map<string, Page>;

  public constructor(private gradient: boolean) {
    this.glyphs = { ascii: new Map(), unicode: new Map() };
    this.scales = { ascii: 1, unicode: 1 };
    this.unreadPages = new Map();
  }

  public async loadImages(fontPath: string) {
    const files = await readdir(fontPath);
    const charactersByPage = Map.groupBy(Object.keys(sizes.unicode), getPageId);

    const pages = await Promise.all(
      files
        .filter((file) => file.endsWith(".png"))
        .map(async (file) => {
          const id = file.replace("unicode_page_", "").replace(".png", "");
          const characters = charactersByPage.get(id);
          if (!characters) return;

          const image = await loadImage(join(fontPath, file));
          return [id, { image, characters }] as const;
        })
    );

    for (const page of pages) {
      if (page) this.unreadPages.set(...page);
    }
  }

  private findGlyph(unicode: string) {
    const asciiGlyph = this.glyphs.ascii.get(unicode);
    if (asciiGlyph) return { glyph: asciiGlyph, isAscii: true };

    const glyph = this.glyphs.unicode.get(unicode);
    return glyph && { glyph, isAscii: false };
  }

  // Decoding every page at load keeps about 50 MB per font that Skia never
  // gives back, so a page is read when one of its characters is first drawn.
  private readPage(unicode: string) {
    if (this.unreadPages.size === 0) return;

    const id = getPageId(unicode.toUpperCase());
    const page = this.unreadPages.get(id);

    if (!page) return;

    this.unreadPages.delete(id);
    this.addGlyphs(new ImageData(page.image), page.characters);
  }

  private addGlyphs(page: ImageData, characters: string[]) {
    const scale = page.width / 256;
    const runs: number[] = [];
    const glyphs: [GlyphSet, string, number, number, number][] = [];

    for (const upperUnicode of characters) {
      const isAscii = upperUnicode in sizes.ascii;
      const set: GlyphSet = isAscii ? "ascii" : "unicode";
      const { start = 0, width } = sizes[set][upperUnicode];

      if (!width) continue;

      const unicode = upperUnicode.toLowerCase();
      const { x, y } = this.getCharacterIndexLocation(unicode, isAscii);
      this.scales[set] = scale;

      const runsStart = runs.length;

      addGlyphRuns(
        runs,
        page,
        (start + x * 16) * scale,
        y * 16 * scale,
        width * scale,
        16 * scale
      );

      glyphs.push([set, unicode, width * scale, runsStart, runs.length]);
    }

    // Glyphs share one buffer per page since a typed array per glyph
    // costs more than most glyphs' runs.
    const pageRuns = Uint8Array.from(runs);

    for (const [set, unicode, width, start, end] of glyphs) {
      this.glyphs[set].set(unicode, { width, runs: pageRuns.subarray(start, end) });
    }
  }

  public measureText(nodes: TextNode[]): { width: number; height: number } {
    if (nodes.length === 0) return { width: 0, height: 0 };

    let width = 0;
    let largestSize = nodes[0].size;

    for (const { text, bold, size } of nodes) {
      if (size > largestSize) largestSize = size;

      for (const char of text) {
        width += this.measureCharacter(char, size, bold);
      }
    }

    const height = largestSize * 10;

    return { width, height };
  }

  public fillText(
    ctx: CanvasRenderingContext2D,
    nodes: TextNode[],
    x: number,
    y: number
  ) {
    const largestSize = Math.max(...nodes.map((node) => node.size));

    for (const {
      text,
      color,
      bold,
      italic,
      underline,
      strikethrough,
      size,
    } of nodes) {
      const adjustY = y + size + (largestSize - size) * 5;

      for (const char of text) {
        x += this.fillCharacter(
          ctx,
          char,
          Math.round(x),
          Math.round(adjustY),
          size,
          bold,
          italic,
          underline,
          strikethrough,
          color
        );
      }
    }
  }

  public lex(text: string, inputState: Partial<TextNode> = {}): TextNode[] {
    const defaultState: Omit<TextNode, "text"> = {
      bold: false,
      italic: false,
      underline: false,
      strikethrough: false,
      color: "#FFFFFF",
      size: 2,
      ...inputState,
    };

    if (!text) return [{ ...defaultState, text: "" }];

    let state = Object.assign({}, defaultState);
    const parts = (text.startsWith("§") ? text : `§f${text}`).split("§");

    const nodes: TextNode[] = [];

    for (const part of parts) {
      if (part.length === 0) continue;

      let token: Token | null = null;
      let matches: RegExpMatchArray | null = null;

      for (const matcher of tokens) {
        matches = part.match(matcher.regex);

        if (matches) {
          token = matcher;
          break;
        }
      }

      if (!matches) continue;

      const effect = token?.effect(
        part,
        matches as RegExpMatchArray,
        defaultState
      );
      let text = effect?.text ?? part;

      if (matches) text = text.slice(matches[0].length);

      state = Object.assign({}, state, effect);

      if (text.length === 0) continue;

      const node: TextNode = {
        ...state,
        text,
      };

      nodes.push(node);
    }

    return nodes;
  }

  private getUnicode(char: string) {
    const hex = (char.codePointAt(0) ?? 0).toString(16);
    return `${"0000".slice(0, Math.max(0, 4 - hex.length))}${hex}`;
  }

  private getCharacterIndexLocation(unicode: string, isAscii: boolean) {
    if (isAscii) {
      const y = positions.findIndex((row) => row.includes(unicode));
      const x = positions[y].indexOf(unicode);

      return {
        x,
        y,
      };
    }

    return {
      x: Number.parseInt(unicode[3], 16),
      y: Number.parseInt(unicode[2], 16),
    };
  }

  private getCharacterMetadata(char: string, size: number) {
    const unicode = this.getUnicode(char);
    let found = this.findGlyph(unicode);

    if (!found) {
      this.readPage(unicode);
      found = this.findGlyph(unicode);
    }

    if (!found) return null;

    const { glyph, isAscii } = found;
    const scale = this.scales[isAscii ? "ascii" : "unicode"];

    return { ...glyph, isAscii, scale, size: scale === 1 ? size / 2 : size };
  }

  private getCharacterSpacing(
    char: string,
    isAscii: boolean,
    size: number,
    scale: number,
    width: number,
    bold: boolean
  ) {
    // Minecraft has weird spacing for the space
    let gap = size * (width + (char === " " ? -2 : 2) * scale);

    if (bold) {
      gap += scale * size;

      if (isAscii) {
        gap += scale * size;
      }
    }

    return gap;
  }

  private measureCharacter(
    char: string,
    textSize: number,
    bold: boolean
  ): number {
    const metadata = this.getCharacterMetadata(char, textSize);

    if (!metadata) return 0;

    return this.getCharacterSpacing(
      char,
      metadata.isAscii,
      metadata.size,
      metadata.scale,
      metadata.width,
      bold
    );
  }

  private fillCharacter(
    ctx: CanvasRenderingContext2D,
    char: string,
    x: number,
    y: number,
    textSize: number,
    bold: boolean,
    italic: boolean,
    underline: boolean,
    strikethrough: boolean,
    color: Fill
  ): number {
    const metadata = this.getCharacterMetadata(char, textSize);

    if (!metadata) return 0;

    const { width, scale, isAscii, runs, size } = metadata;

    ctx.filter = this.gradient ? "brightness(15%)" : "brightness(25%)";

    this.fillFormattedCharacter(
      ctx,
      runs,
      x,
      y,
      width,
      scale,
      size,
      color,
      underline,
      strikethrough,
      bold,
      italic,
      isAscii,
      true
    );

    ctx.filter = "brightness(100%)";

    this.fillFormattedCharacter(
      ctx,
      runs,
      x,
      y,
      width,
      scale,
      size,
      color,
      underline,
      strikethrough,
      bold,
      italic,
      isAscii,
      false
    );

    return this.getCharacterSpacing(char, isAscii, size, scale, width, bold);
  }

  private fillFormattedCharacter(
    ctx: CanvasRenderingContext2D,
    runs: Uint8Array,
    x: number,
    y: number,
    width: number,
    scale: number,
    size: number,
    color: Fill,
    underline: boolean,
    strikethrough: boolean,
    bold: boolean,
    italic: boolean,
    isAscii: boolean,
    isShadow: boolean
  ) {
    let characterX = x;
    let characterY = y;

    if (isShadow) {
      const offset = isAscii ? 2 : 1;
      characterX += offset * scale * size;
      characterY += offset * scale * size;

      x += 2 * scale * size;
      y += 2 * scale * size;
    }

    this.fillPlainCharacter(
      ctx,
      runs,
      characterX,
      characterY,
      scale,
      size,
      color,
      italic
    );

    if (underline) this.fillUnderline(ctx, x, y, width, scale, size, color);
    if (strikethrough)
      this.fillStrikethrough(ctx, x, y, width, scale, size, color);

    if (bold) {
      this.fillPlainCharacter(
        ctx,
        runs,
        characterX + scale * size,
        characterY,
        scale,
        size,
        color,
        italic
      );

      const boldOffset = 2 * scale * size;

      if (isAscii)
        this.fillPlainCharacter(
          ctx,
          runs,
          characterX + boldOffset,
          characterY,
          scale,
          size,
          color,
          italic
        );

      if (underline)
        this.fillUnderline(ctx, x + boldOffset, y, width, scale, size, color);
      if (strikethrough)
        this.fillStrikethrough(
          ctx,
          x + boldOffset,
          y,
          width,
          scale,
          size,
          color
        );
    }
  }

  private fillPlainCharacter(
    ctx: CanvasRenderingContext2D,
    runs: Uint8Array,
    x: number,
    y: number,
    scale: number,
    size: number,
    color: Fill,
    italic: boolean
  ) {
    function createLetterPath(filter?: (y: number) => boolean) {
      ctx.beginPath();

      for (let i = 0; i < runs.length; i += 3) {
        const runX = runs[i];
        const runY = runs[i + 1];
        const length = runs[i + 2];

        if (filter && !filter(runY)) continue;

        let offset = 0;

        if (italic) {
          if (runY < 2 * scale) offset = 2;
          else if (runY < 6 * scale) offset = 1;
          else if (runY < 10 * scale) offset = 0;
          else if (runY < 14 * scale) offset = -1;
          else if (runY < 16 * scale) offset = -2;

          offset *= scale * size;
        }

        ctx.rect(
          x + offset + runX * size,
          y + runY * size,
          length * size,
          size
        );
      }

      ctx.closePath();
    }

    createLetterPath();
    ctx.fillStyle = color;
    ctx.fill();

    if (!this.gradient) return;

    ctx.globalCompositeOperation = "soft-light";

    createLetterPath((y) => y < 4 * scale);
    ctx.fillStyle = GRADIENT_TOP_OVERLAY;
    ctx.fill();

    createLetterPath((y) => y > 10 * scale);
    ctx.fillStyle = GRADIENT_BOTTOM_OVERLAY;
    ctx.fill();

    ctx.globalCompositeOperation = "source-over";
  }

  private fillUnderline(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    scale: number,
    size: number,
    color: Fill
  ) {
    ctx.fillStyle = color;

    ctx.fillRect(
      x - 2 * scale * size,
      y + 16 * size * scale,
      width * size + 4 * scale * size,
      2 * scale * size
    );

    if (this.gradient) {
      ctx.globalCompositeOperation = "soft-light";
      ctx.fillStyle = GRADIENT_BOTTOM_OVERLAY;
      ctx.fillRect(
        x - 2 * scale * size,
        y + 16 * size * scale,
        width * size + 4 * scale * size,
        2 * scale * size
      );
      ctx.globalCompositeOperation = "source-over";
    }
  }

  private fillStrikethrough(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    scale: number,
    size: number,
    color: Fill
  ) {
    ctx.fillStyle = color;

    ctx.fillRect(
      x,
      y + 6 * scale * size,
      width * size + 2 * scale * size,
      2 * scale * size
    );
  }
}
