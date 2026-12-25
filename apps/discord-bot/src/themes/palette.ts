/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Box, type Fill, hexToRgb, parseColor, rgbToString } from "@statsify/rendering";
import { UserPalette, type UserTheme } from "@statsify/schemas";

export interface Palette {
  background?: Fill | null;
  boxes?: {
    color?: Fill;
    shadowOpacity?: number;
  };
}

const getPresetPalette = (palette: UserPalette): Palette | undefined => {
  switch (palette) {
    case UserPalette.DEFAULT:
      return undefined;

    case UserPalette.DARK:
      return {
        boxes: {
          color: "rgba(0, 0, 0, 0.75)",
          shadowOpacity: 0.6,
        },
      };

    case UserPalette.LIGHT:
      return {
        boxes: {
          color: "rgba(220, 220, 240, 0.65)",
          shadowOpacity: 0.4,
        },
        background: "rgba(0, 0, 0, 0.32)",
      };

    case UserPalette.NO_BACKGROUNDS:
      return {
        background: null,
      };
  }
};

export const getColorPalette = ({
  palette = UserPalette.DEFAULT,
  boxColor,
}: UserTheme): Palette | undefined => {
  const preset = getPresetPalette(palette);
  if (boxColor === undefined || boxColor === null) return preset;

  const [, , , alpha] = parseColor((preset?.boxes?.color as string) ?? Box.DEFAULT_COLOR);
  const [red, green, blue] = hexToRgb(boxColor.toString(16).padStart(6, "0"));

  return {
    ...preset,
    boxes: { ...preset?.boxes, color: rgbToString([red, green, blue, alpha]) },
  };
};
