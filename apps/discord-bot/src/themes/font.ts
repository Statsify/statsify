/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { DEFAULT_FONT, type Font } from "@statsify/rendering";
import { UserFont } from "@statsify/schemas";

export function getFont(font: UserFont): Font {
  switch (font) {
    case UserFont.HD:
      return { family: "Minecraft HD", gradient: false };

    case UserFont.FPACK:
      return { family: "Minecraft FPack", gradient: true };

    default:
      return DEFAULT_FONT;
  }
}
