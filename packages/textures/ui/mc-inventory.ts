/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import init, {
  InventorySize,
  Pack,
  type Pixels,
  Textures,
  layout,
  msPerTick,
  titleOrigin,
} from "../pkg/statsify_textures.js";
import type { ItemStack, TextComponent } from "../index.js";
import { tooltipOverlay } from "./tooltip-overlay.js";

export interface TooltipChange {
  item: ItemStack;
  slot: number;
  lines: TextComponent[];
  clientX: number;
  clientY: number;
  pointerType: string;
}

const HIGHLIGHT = "rgba(255, 255, 255, 0.5)";

// The site's Minecraft.ttf has 16 GUI pixels to the em
const STYLE = `
  .frame { position: relative; width: fit-content; }
  canvas { display: block; image-rendering: pixelated; }
  .text {
    position: absolute; inset: 0; pointer-events: none; white-space: pre;
    font-family: var(--mc-inventory-font, "Minecraft");
  }
  .text > span { position: absolute; line-height: 0.5em; text-box: trim-both cap alphabetic; }
  [part="title"] { color: #404040; }
  [part="count"] { color: #ffffff; text-shadow: var(--gui-pixel) var(--gui-pixel) 0 #3f3f3f; }
  .highlight { position: absolute; display: none; pointer-events: none; background: ${HIGHLIGHT}; }
`;

const ATLAS_MAP_DOWNLOAD_TIMEOUT = 10_000;
const SKIN_DOWNLOAD_TIMEOUT = 10_000;
const LARGE_DOWNLOAD_TIMEOUT = 60_000;

let wasm: ReturnType<typeof init> | undefined;

function loadWasm() {
  wasm ??= init().catch((error: unknown) => {
    wasm = undefined;
    throw error;
  });

  return wasm;
}

async function download(url: string | URL, timeout: number) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new Error(`${url}: ${response.status} ${response.statusText}`);
  return response;
}

async function downloadBytes(url: string | URL, timeout: number) {
  const response = await download(url, timeout);
  return new Uint8Array(await response.arrayBuffer());
}

export async function loadPacks(urls: (string | URL)[]) {
  const [zips] = await Promise.all([
    Promise.all(urls.map((url) => downloadBytes(url, LARGE_DOWNLOAD_TIMEOUT))),
    loadWasm(),
  ]);

  return Textures.fromPacks(zips.map((zip, index) => new Pack(`${urls[index]}`, zip)));
}

export async function loadAtlas(url: string | URL) {
  const response = await download(url, ATLAS_MAP_DOWNLOAD_TIMEOUT);
  const json = await response.text();
  const { image } = JSON.parse(json) as { image: string };

  const [png] = await Promise.all([
    downloadBytes(new URL(image, response.url), LARGE_DOWNLOAD_TIMEOUT),
    loadWasm(),
  ]);

  return Textures.fromAtlas(json, png);
}

interface Resources {
  tooltips: WeakMap<ItemStack, { scale: number; image: ImageData }>;
  skins: Map<string, Promise<void>>;
}

const resources = new WeakMap<Textures, Resources>();

function resourcesFor(textures: Textures) {
  let shared = resources.get(textures);

  if (!shared) {
    shared = { tooltips: new WeakMap(), skins: new Map() };
    resources.set(textures, shared);
  }

  return shared;
}

// The texture server allows cross-origin reads
async function withSkins(textures: Textures, items: (ItemStack | undefined)[]) {
  const { skins } = resourcesFor(textures);
  const urls = new Set(items.map((item) => item?.skin).filter((url) => url !== undefined));
  const failed = new Set<string>();

  await Promise.all(
    [...urls].map(async (url) => {
      let loading = skins.get(url);

      if (!loading) {
        loading = downloadBytes(url, SKIN_DOWNLOAD_TIMEOUT).then((png) =>
          textures.addSkin(url, png)
        );
        skins.set(url, loading);
        loading.catch(() => skins.delete(url));
      }

      await loading.catch(() => failed.add(url));
    })
  );

  return items.map((item) =>
    item?.skin && failed.has(item.skin) ? { ...item, skin: undefined } : item
  );
}

function imageData(pixels: Pixels) {
  const { width, height } = pixels;
  return new ImageData(pixels.intoRgba(), width, height);
}

interface View {
  textures: Textures;
  size: InventorySize;
  atlas: boolean;
  // This can trail `slots` until the next draw finishes
  items: (ItemStack | undefined)[];
  moving?: { slots: string; still: Pixels };
  frame: ImageData;
}

// With an atlas, the title and counts are HTML and the page draws tooltips
export class McInventory extends HTMLElement {
  static observedAttributes = ["rows", "cols", "scale", "label", "layout", "freeze"];

  // Moving inventories share one clock, so their animations stay in step
  static #playing = new Set<McInventory>();
  static #clock = 0;
  static #frame?: number;

  #canvas = document.createElement("canvas");
  #text = document.createElement("div");
  #highlight = document.createElement("div");
  #textures?: Textures;
  #items: (ItemStack | undefined)[] = [];
  #hovered = -1;
  #drawing = 0;
  #view?: View;
  #onScreen = false;
  #tooltipOpen = false;

  #observer = new IntersectionObserver((entries) => {
    this.#onScreen = entries.at(-1)!.isIntersecting;
    this.#updatePlaying();
  });

  static #run(time: number) {
    const tick = Math.floor(time / msPerTick());

    if (tick !== McInventory.#clock) {
      McInventory.#clock = tick;
      for (const inventory of McInventory.#playing) inventory.#step();
    }

    McInventory.#frame =
      McInventory.#playing.size > 0 ? requestAnimationFrame(McInventory.#run) : undefined;
  }

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = STYLE;
    const frame = document.createElement("div");
    frame.className = "frame";
    this.#text.className = "text";
    this.#highlight.className = "highlight";
    frame.append(this.#canvas, this.#text, this.#highlight);
    root.append(style, frame);

    this.#canvas.addEventListener("pointermove", (event) => this.#hover(event));
    this.#canvas.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse") return;
      this.unhover();
      this.#hover(event);
    });
    // A touch the browser takes over for a scroll ends in pointercancel
    this.#canvas.addEventListener("pointercancel", () => this.unhover());
    this.#canvas.addEventListener("pointerleave", (event) => {
      // A lifted finger leaves too, which would close its tap's tooltip
      if (event.pointerType === "touch") return;
      this.unhover();
    });
  }

  get pack() {
    return this.#textures;
  }

  set pack(textures: Textures | undefined) {
    this.#textures = textures;
    this.unhover();
    void this.#draw();
  }

  get slots() {
    return this.#items;
  }

  set slots(slots: (ItemStack | undefined)[]) {
    this.#items = slots;
    this.unhover();
    void this.#draw();
  }

  connectedCallback() {
    this.#observer.observe(this.#canvas);
    void this.#draw();
  }

  disconnectedCallback() {
    this.#drawing++;
    this.#observer.unobserve(this.#canvas);
    this.unhover();
    this.#onScreen = false;
    this.#updatePlaying();
  }

  attributeChangedCallback() {
    void this.#draw();
  }

  unhover() {
    if (this.#hovered < 0) return;
    this.#hovered = -1;
    this.#show();
    tooltipOverlay().release(this);
    this.#changeTooltip();
  }

  #size() {
    const [rows, cols] = layout(this.getAttribute("layout") ?? "") ?? layout("chest")!;

    return new InventorySize(
      Number(this.getAttribute("rows") ?? rows),
      Number(this.getAttribute("cols") ?? cols),
      Number(this.getAttribute("scale") ?? 2),
      this.getAttribute("label")
    );
  }

  get #tick() {
    return this.hasAttribute("freeze") ? 0 : McInventory.#clock;
  }

  #hover(event: PointerEvent) {
    if (!this.#view) return;

    const { textures, size, atlas, items } = this.#view;
    const bounds = this.#canvas.getBoundingClientRect();
    const slot =
      size.slotAt(
        (event.clientX - bounds.left) / (size.scale * (bounds.width / this.#canvas.width)),
        (event.clientY - bounds.top) / (size.scale * (bounds.height / this.#canvas.height))
      ) ?? -1;
    const overlay = tooltipOverlay();

    if (slot === this.#hovered) {
      if (atlas) this.#changeTooltip(event);
      else overlay.move(event);
      return;
    }

    this.#hovered = slot;
    this.#show();

    if (atlas) {
      overlay.claim(this);
      this.#changeTooltip(event);
      return;
    }

    const item = items[slot];
    if (!item) {
      overlay.claim(this);
      overlay.hide();
      return;
    }

    const { tooltips } = resourcesFor(textures);
    let tooltip = tooltips.get(item);

    if (tooltip?.scale !== size.scale) {
      const pixels = textures.renderTooltip(JSON.stringify(item), size.scale, this.#tick);
      tooltip = { scale: size.scale, image: imageData(pixels) };
      tooltips.set(item, tooltip);
    }

    overlay.show(tooltip.image, size.scale, event, this);
  }

  #changeTooltip(event?: PointerEvent) {
    const item = event && this.#view?.items[this.#hovered];
    if (!item && !this.#tooltipOpen) return;
    this.#tooltipOpen = Boolean(item);

    const detail: TooltipChange | null =
      item && this.#view
        ? {
            item,
            slot: this.#hovered,
            lines: JSON.parse(this.#view.textures.tooltipLines(JSON.stringify(item))),
            clientX: event.clientX,
            clientY: event.clientY,
            pointerType: event.pointerType,
          }
        : null;

    const change = () =>
      new CustomEvent("mc-tooltip-change", {
        detail,
        bubbles: true,
        composed: true,
      });
    this.dispatchEvent(change());
    // A removed element's events don't reach the page, so close on the document
    if (!this.isConnected) document.dispatchEvent(change());
  }

  #placeText(size: InventorySize, shown: (ItemStack | undefined)[]) {
    const labels: HTMLSpanElement[] = [];

    const place = (
      part: string,
      text: string,
      top: number,
      side: "left" | "right",
      offset: number
    ) => {
      const label = document.createElement("span");
      label.setAttribute("part", part);
      label.textContent = text;
      label.style.top = `${top * size.scale}px`;
      label.style[side] = `${offset * size.scale}px`;
      labels.push(label);
    };

    const [titleX, titleY] = titleOrigin();
    if (size.title) place("title", size.title, titleY, "left", titleX);

    for (const [slot, item] of shown.entries()) {
      if (!item?.count || item.count <= 1) continue;
      const [right, top] = size.countOrigin(slot);
      place("count", `${item.count}`, top, "right", size.width - right);
    }

    this.#text.style.fontSize = `${16 * size.scale}px`;
    this.#text.style.setProperty("--gui-pixel", `${size.scale}px`);
    this.#text.replaceChildren(...labels);
  }

  async #draw() {
    const drawing = ++this.#drawing;
    if (!this.isConnected || !this.#textures) return;

    const textures = this.#textures;
    const size = this.#size();
    const shown = this.#items.slice(0, size.rows * size.cols);
    const drawn = await withSkins(textures, shown);

    if (drawing !== this.#drawing) {
      size.free();
      return;
    }

    const tick = this.#tick;
    const frozen = this.hasAttribute("freeze");
    const moving = new Set<number>();
    for (const [slot, item] of shown.entries())
      if (item && !frozen && textures.animates(JSON.stringify(item))) moving.add(slot);

    const slots = (still: boolean) =>
      JSON.stringify(drawn.map((item, slot) => (moving.has(slot) === still ? undefined : item)));
    const still = textures.renderInventory(slots(true), size, tick);
    const view: View = {
      textures,
      size,
      atlas: !textures.hasFont,
      items: shown,
      moving: moving.size > 0 ? { slots: slots(false), still } : undefined,
      frame: imageData(
        moving.size > 0 ? textures.drawSlots(still, slots(false), size, tick) : still
      ),
    };

    this.#view?.size.free();
    this.#view?.moving?.still.free();
    this.#view = view;
    this.#canvas.width = view.frame.width;
    this.#canvas.height = view.frame.height;
    if (view.atlas) this.#placeText(size, shown);
    else this.#text.replaceChildren();
    this.#show();
    this.#updatePlaying();
  }

  #step() {
    const view = this.#view;
    if (!view?.moving) return;

    const { textures, moving, size } = view;
    view.frame = imageData(textures.drawSlots(moving.still, moving.slots, size, this.#tick));
    this.#show();
  }

  #show() {
    if (!this.#view) return;

    const { size, atlas, frame } = this.#view;
    const ctx = this.#canvas.getContext("2d")!;
    ctx.putImageData(frame, 0, 0);

    const origin = this.#hovered >= 0 ? size.slotOrigin(this.#hovered) : undefined;
    this.#highlight.style.display = atlas && origin ? "block" : "none";
    if (!origin) return;

    const [left, top, side] = [
      (origin[0] + 1) * size.scale,
      (origin[1] + 1) * size.scale,
      16 * size.scale,
    ];

    // An atlas's counts are HTML, so the highlight is too, to dim them
    if (atlas) {
      Object.assign(this.#highlight.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${side}px`,
        height: `${side}px`,
      });
    } else {
      ctx.fillStyle = HIGHLIGHT;
      ctx.fillRect(left, top, side, side);
    }
  }

  #updatePlaying() {
    if (this.#onScreen && this.#view?.moving) McInventory.#playing.add(this);
    else McInventory.#playing.delete(this);

    if (McInventory.#playing.size > 0 && McInventory.#frame === undefined) {
      McInventory.#frame = requestAnimationFrame(McInventory.#run);
    }
  }
}

if (!customElements.get("mc-inventory")) customElements.define("mc-inventory", McInventory);
