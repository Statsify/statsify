/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { err, ok, type Result } from "neverthrow";

export function getOrThrow<T, E>(result: Result<T, E>): T {
  return result.match(
    (value) => value,
    (error) => {
      throw error;
    }
  );
}

export function nullableToResult<T, E>(value: T | null | undefined, onNull: () => E) {
  if (value === null || value === undefined) {
    return err(onNull());
  }

  return ok(value);
}
