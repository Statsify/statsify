/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

type Fn = (...args: never[]) => unknown;

// Start's loader serializability check rejects schema classes, since they
// declare methods.
export type Json<T> = T extends string | number | boolean | null | undefined
  ? T
  : T extends Date
    ? string
    : T extends Fn
      ? never
      : T extends readonly unknown[]
        ? { [K in keyof T]: Json<T[K]> }
        : T extends object
          ? { [K in keyof T as T[K] extends Fn ? never : K]: Json<T[K]> }
          : T;
