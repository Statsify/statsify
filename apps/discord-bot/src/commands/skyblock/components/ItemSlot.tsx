/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type HeadLoader, getItemIcon } from "../icons.js";
import type { Canvas } from "skia-canvas";
import type { ItemTexture } from "@statsify/skyblock";

export type ItemIcons = Map<ItemTexture, Canvas>;

const ICON_SIZE = 32;

export interface TexturedItem {
  texture?: ItemTexture;
}

export async function loadItemIcons(
  items: TexturedItem[],
  loadHead: HeadLoader
): Promise<ItemIcons> {
  const icons: ItemIcons = new Map();

  await Promise.all(
    items.map(async ({ texture }) => {
      const image = texture && (await getItemIcon(texture, { size: ICON_SIZE, loadHead }));
      if (image) icons.set(texture, image);
    })
  );

  return icons;
}

export interface ItemSlotProps {
  icon?: Canvas;
  size?: number;
}

export const ItemSlot = ({ icon, size = ICON_SIZE }: ItemSlotProps) =>
  icon ? <img image={icon} width={size} height={size} /> : <div width={size} height={size} />;
