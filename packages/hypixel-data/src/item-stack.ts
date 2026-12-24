/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export interface PotionEffect {
  id: string;
  amplifier?: number;
}

export interface ItemStack {
  id: string;
  itemModel?: string;
  // Hypixel's 1.8.9 items carry this as ExtraAttributes
  customData?: Record<string, unknown>;
  damage?: number;
  color?: number;
  effects?: PotionEffect[];
  skin?: string;
}

export const withNamespace = (id: string) => (id.includes(":") ? id : `minecraft:${id}`);

export const withoutNamespace = (id: string) => id.replace(/^minecraft:/, "");
