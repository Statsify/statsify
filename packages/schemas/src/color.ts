/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import { minecraftColors as colors } from "@statsify/util";

export type ColorCode = (typeof colors)[number]["code"];

export type ColorHex = (typeof colors)[number]["hex"];

/**
 * The name of the color in all caps
 */
export type ColorId = (typeof colors)[number]["id"];

export class Color {
  @Field({ type: () => String })
  code: ColorCode;

  @Field({ type: () => String })
  hex: ColorHex;

  @Field({ type: () => String })
  id: ColorId;

  constructor(code: string) {
    const color = colors.find((c) => c.code === code || c.hex === code || c.id === code)!;

    // oxlint-disable no-unnecessary-condition -- Hypixel can send a color missing from the list
    this.code = color?.code;
    this.hex = color?.hex;
    this.id = color?.id;
    // oxlint-enable no-unnecessary-condition
  }

  toString() {
    return this.code;
  }
}
