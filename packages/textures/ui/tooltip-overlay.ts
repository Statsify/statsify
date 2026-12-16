/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { McInventory } from "./mc-inventory.js";
import { tooltipPadding } from "../pkg/statsify_textures.js";

// 1.8 draws tooltip text this many GUI pixels right of and above the cursor
const CURSOR_OFFSET = 12;

class TooltipOverlay {
  #canvas = document.createElement("canvas");
  #scale = 1;
  #owner?: McInventory;

  constructor() {
    Object.assign(this.#canvas.style, {
      position: "fixed",
      zIndex: "1000",
      pointerEvents: "none",
      imageRendering: "pixelated",
      display: "none",
    });

    document.body.append(this.#canvas);

    // A tap opens a tooltip until the next tap outside its inventory
    document.addEventListener("pointerdown", (event) => {
      if (this.#owner && !event.composedPath().includes(this.#owner)) this.#owner.unhover();
    });
  }

  claim(owner: McInventory) {
    if (owner !== this.#owner) this.#owner?.unhover();
    this.#owner = owner;
  }

  show(tooltip: ImageData, scale: number, event: PointerEvent, owner: McInventory) {
    this.claim(owner);

    this.#canvas.width = tooltip.width;
    this.#canvas.height = tooltip.height;
    this.#canvas.getContext("2d")!.putImageData(tooltip, 0, 0);
    this.#scale = scale;
    this.#canvas.style.display = "block";
    this.move(event);
  }

  move(event: PointerEvent) {
    const { width, height } = this.#canvas;
    const padding = tooltipPadding();
    let left = event.clientX + (CURSOR_OFFSET - padding) * this.#scale;
    let top = event.clientY - (CURSOR_OFFSET + padding) * this.#scale;

    if (left + width > innerWidth) left = event.clientX - width - CURSOR_OFFSET * this.#scale;
    if (top + height > innerHeight) top = innerHeight - height - 2 * this.#scale;

    this.#canvas.style.left = `${Math.max(0, left)}px`;
    this.#canvas.style.top = `${Math.max(0, top)}px`;
  }

  hide() {
    this.#canvas.style.display = "none";
  }

  release(owner: McInventory) {
    if (owner !== this.#owner) return;
    this.hide();
    this.#owner = undefined;
  }
}

let overlay: TooltipOverlay | undefined;

export const tooltipOverlay = () => (overlay ??= new TooltipOverlay());
