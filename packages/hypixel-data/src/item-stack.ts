/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

// In the order of 1.8 wool's Damage values
export const DYE_COLORS = [
  "white",
  "orange",
  "magenta",
  "light_blue",
  "yellow",
  "lime",
  "pink",
  "gray",
  "light_gray",
  "cyan",
  "purple",
  "blue",
  "brown",
  "green",
  "red",
  "black",
] as const;

export type DyeColor = (typeof DYE_COLORS)[number];

export type TextComponent =
  | string
  | TextComponent[]
  | {
      text?: string;
      color?: string;
      bold?: boolean;
      italic?: boolean;
      underlined?: boolean;
      strikethrough?: boolean;
      obfuscated?: boolean;
      extra?: TextComponent[];
    };

export interface PotionEffect {
  id: string;
  amplifier?: number;
}

export interface BannerLayer {
  pattern: string;
  color: DyeColor;
}

export interface ItemStack {
  id: string;
  itemModel?: string;
  // Hypixel's 1.8.9 items carry this as ExtraAttributes
  customData?: Record<string, unknown>;
  count?: number;
  damage?: number;
  color?: number;
  effects?: PotionEffect[];
  enchanted?: boolean;
  skin?: string;
  // Bottom layer first
  patterns?: BannerLayer[];
  // Banners take their base color from their id
  baseColor?: DyeColor;
  name?: TextComponent;
  lore?: TextComponent[];
  tooltip?: TextComponent[];
  unbreakable?: boolean;
  hideFlags?: number;
}

export const withNamespace = (id: string) => (id.includes(":") ? id : `minecraft:${id}`);

export const withoutNamespace = (id: string) => id.replace(/^minecraft:/, "");
