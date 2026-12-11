/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

"use client";

import { createElement, useEffect, useRef } from "react";
import type { McInventory, TooltipChange } from "./mc-inventory.js";
import type { ItemStack } from "../index.js";
import type { Textures } from "../pkg/statsify_textures.js";

interface InventoryProps {
  pack: Textures;
  slots: (ItemStack | undefined)[];
  rows?: number;
  cols?: number;
  scale?: number;
  label?: string;
  layout?: string;
  freeze?: boolean;
  onTooltipChange?: (change: TooltipChange | null) => void;
}

// React would set `pack` and `slots` as attributes before the element loads
export function Inventory({ pack, slots, onTooltipChange, ...attributes }: InventoryProps) {
  const ref = useRef<McInventory>(null);

  useEffect(() => {
    const fill = async () => {
      await import("./mc-inventory.js");
      if (!ref.current) return;
      ref.current.pack = pack;
      ref.current.slots = slots;
    };

    void fill();
  }, [pack, slots]);

  useEffect(() => {
    const element = ref.current;
    if (!element || !onTooltipChange) return;

    const listener = (event: Event) =>
      onTooltipChange((event as CustomEvent<TooltipChange | null>).detail);
    element.addEventListener("mc-tooltip-change", listener);
    return () => element.removeEventListener("mc-tooltip-change", listener);
  }, [onTooltipChange]);

  return createElement("mc-inventory", { ref, ...attributes });
}
