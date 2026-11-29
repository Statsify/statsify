/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { minecraftColors } from "@statsify/util/minecraft-colors";

const getColorHex = (code: string) => minecraftColors.find((color) => color.code === code)!.hex;

export const colors = {
  minecraft: {
    black: getColorHex("§0"),
    darkBlue: getColorHex("§1"),
    darkGreen: getColorHex("§2"),
    darkAqua: getColorHex("§3"),
    darkRed: getColorHex("§4"),
    darkPurple: getColorHex("§5"),
    gold: getColorHex("§6"),
    gray: getColorHex("§7"),
    darkGray: getColorHex("§8"),
    blue: getColorHex("§9"),
    green: getColorHex("§a"),
    aqua: getColorHex("§b"),
    red: getColorHex("§c"),
    pink: getColorHex("§d"),
    yellow: getColorHex("§e"),
    white: getColorHex("§f"),
  },
  blueify: {
    100: "#d0efff",
    200: "#7dc6fa",
    300: "#2a9df4",
    400: "#2492e7",
    500: "#1e86da",
    600: "#187bcd",
    700: "#1571bf",
    800: "#1167b1",
  },
  redify: {
    100: "#ffd0d7",
    200: "#f42a37",
    300: "#cd1820",
    400: "#b11117",
    500: "#a10b10",
  },
  blackify: {
    700: "#292929",
    800: "#1d1d1d",
    950: "#111111",
  },
  discord: {
    500: "rgb(88 101 242)",
  },
} as const;

// The gradient blends with `overlay` inside the box only, so the background shows through untinted.
// Lengths are in px.
export const panel = {
  background: "rgb(0 0 0 / 0.5)",
  overlay: {
    from: "rgb(255 255 255 / 0.06)",
    to: "rgb(0 0 0 / 0.5)",
  },
  bevel: 4,
  shadow: 8,
  shadowOpacity: 0.42,
} as const;

const SANS = [
  // "Mona" is an OFL Reserved Font Name, so the subset font is renamed.
  "\"Statsify Sans\"",
  "\"Noto Sans\"",
  "\"Noto Sans Thai\"",
  "system-ui",
  "\"Hiragino Sans\"",
  "\"PingFang SC\"",
  "\"PingFang TC\"",
  "\"Microsoft YaHei\"",
  "\"Apple SD Gothic Neo\"",
  "\"Malgun Gothic\"",
  "sans-serif",
];

export const type = {
  families: {
    // A glyph neither the pixel font nor its Unifont slices have comes from the sans stack.
    minecraft: ["\"Minecraft\"", ...SANS].join(", "),
    sans: SANS.join(", "),
  },
  // Sizes are in px.
  scale: [16, 20, 24, 32, 48, 64, 112],
} as const;
