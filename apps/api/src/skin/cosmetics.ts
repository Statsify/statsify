/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ORPCError } from "@orpc/server";

// Leather is dyed with 1.8's dye names and colors
export const DYES = {
  WHITE: 0xff_ff_ff,
  ORANGE: 0xd8_7f_33,
  MAGENTA: 0xb2_4c_d8,
  LIGHT_BLUE: 0x66_99_d8,
  YELLOW: 0xe5_e5_33,
  LIME: 0x7f_cc_19,
  PINK: 0xf2_7f_a5,
  GRAY: 0x4c_4c_4c,
  SILVER: 0x99_99_99,
  CYAN: 0x4c_7f_99,
  PURPLE: 0x7f_3f_b2,
  BLUE: 0x33_4c_b2,
  BROWN: 0x66_4c_33,
  GREEN: 0x66_7f_33,
  RED: 0x99_33_33,
  BLACK: 0x19_19_19,
} as const;

export function lookup<T extends object>(registry: T, key: string, error: string): T[keyof T] {
  if (!Object.hasOwn(registry, key)) throw new ORPCError("BAD_REQUEST", { message: error });
  return registry[key as keyof T];
}
