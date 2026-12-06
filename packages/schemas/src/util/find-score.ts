/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

/**
 * @description Finds the element in the array where the `score` value is is greater than the `req` value but less than the next `req`.
 * @param data An array of objects with a `req` property
 * @param score The value to compare against
 * @returns The index of the element that meets the condition
 */
export const findScoreIndex = <T extends { req: number }>(data: T[], score = 0): number =>
  data.findIndex(
    ({ req }, index, arr) =>
      score >= req && ((arr[index + 1] && score < arr[index + 1].req) || !arr[index + 1])
  );

/**
 *
 * @description Finds the element in the array where the `score` value is is greater than the `req` value but less than the next `req`.
 * @param data An array of objects with a `req` property
 * @param score The value to compare against
 * @returns The element that meets the condition
 */
export const findScore = <T extends { req: number }>(data: T[], score = 0): T =>
  data[findScoreIndex(data, score)];

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("findScore", () => {
    const scores = [{ req: 0 }, { req: 10 }, { req: 20 }, { req: 30 }];

    it("finds the correct score", () => {
      expect(findScore(scores, 25)).toMatchObject({ req: 20 });
      expect(findScore(scores, 35)).toMatchObject({ req: 30 });
      expect(findScore(scores, 0)).toMatchObject({ req: 0 });
    });
  });
}
