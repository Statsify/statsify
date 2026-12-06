/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { isObject } from "@statsify/math";
import type { APIData } from "#api-data";

export type Flatten<T> = Record<string | keyof T, any>;

/**
 *
 * @param data The object to be flattened
 * @param prefix The prefix to be added to the keys
 * @param dest The object to be flattened into
 * @returns The flattened object
 * @example ```ts
 * flatten({ a: { b: 1, c: 2 }, d: 3 }); // { 'a.b': 1, 'a.c': 2, 'd': 3 }
 * ```
 */
export const flatten = <T>(data: T, prefix = "", dest: APIData = {}): Flatten<T> => {
  if (isObject(data)) {
    for (const key of Object.keys(data ?? {})) {
      const tmpPrefix = prefix.length > 0 ? `${prefix}.${key}` : prefix + key;
      flatten(data[key as keyof T], tmpPrefix, dest);
    }
  } else {
    dest[prefix] = data;
  }

  return dest as Flatten<T>;
};

/**
 *
 * @param data The object to be unflattened
 * @example ```ts
 * unflatten({ 'stats.bedwars.wins': 1 }); // { stats: { bedwars: { wins: 1 } } }
 * ```
 */
export const unflatten = <T>(instance: Flatten<T>): T => {
  const result: APIData = {};
  const obj = instance as APIData;

  for (const key of Object.keys(obj)) {
    if (key.includes(".")) {
      const path = key.split(".");
      const x = path.pop();

      const body = path.reduce((cur, p) => {
        if (!(p in cur)) cur[p] = {};
        return cur[p];
      }, result);

      body[x ?? ""] = obj[key];
    } else {
      result[key] = obj[key];
    }
  }

  return result as T;
};

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("flatten", () => {
    it("should flatten objects", () => {
      expect(flatten({ a: 1 })).toMatchObject({ a: 1 });
      expect(flatten({ a: { b: { c: 1 } } })).toMatchObject({ "a.b.c": 1 });
      expect(flatten({ a: { b: { c: 1, d: 2 } } })).toMatchObject({
        "a.b.c": 1,
        "a.b.d": 2,
      });
      expect(flatten({ a: [{ b: { c: 1 } }] })).toMatchObject({ a: [{ b: { c: 1 } }] });
    });
  });

  suite("unflatten", () => {
    it("should unflatten objects", () => {
      expect(unflatten({ a: 1 })).toMatchObject({ a: 1 });
      expect(unflatten({ "a.b.c": 1 })).toMatchObject({ a: { b: { c: 1 } } });
      expect(unflatten({ "a.b.c": 1, "a.b.d": 2 })).toMatchObject({
        a: { b: { c: 1, d: 2 } },
      });
      expect(unflatten({ a: [{ b: { c: 1 } }] })).toMatchObject({ a: [{ b: { c: 1 } }] });
    });
  });
}
