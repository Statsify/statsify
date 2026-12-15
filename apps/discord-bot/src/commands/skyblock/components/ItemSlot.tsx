/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type HeadLoader, getItemIcon } from "../icons.js";
import { loadImage } from "@statsify/rendering";
import type { Image } from "skia-canvas";
import type { ItemTexture } from "@statsify/skyblock";

export type ItemIcons = Map<ItemTexture, Image>;

const ICON_SIZE = 32;

export async function loadItemIcon(texture: ItemTexture, loadHead: HeadLoader, size = ICON_SIZE) {
  const icon = await getItemIcon(texture, { size, loadHead });
  return icon && loadImage(icon);
}

export async function loadItemIcons(
  textures: ItemTexture[],
  loadHead: HeadLoader
): Promise<ItemIcons> {
  const images = await Promise.all(textures.map((texture) => loadItemIcon(texture, loadHead)));

  const icons: ItemIcons = new Map();
  for (const [index, texture] of textures.entries()) {
    const image = images[index];
    if (image) icons.set(texture, image);
  }

  return icons;
}

export interface ItemSlotProps {
  icon?: Image;
  size?: number;
}

export const ItemSlot = ({ icon, size = ICON_SIZE }: ItemSlotProps) =>
  icon ? <img image={icon} width={size} height={size} /> : <div width={size} height={size} />;
