/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

/**
 * Whether a player without a skin gets Alex rather than Steve, by the rule before 1.19.3 added seven more defaults:
 * `UUID.hashCode() & 1`, the XOR of the last hex digit of each of the UUID's four 32-bit words.
 */
export const isAlex = (uuid: string) =>
  ((Number.parseInt(uuid[7], 16) ^
    Number.parseInt(uuid[15], 16) ^
    Number.parseInt(uuid[23], 16) ^
    Number.parseInt(uuid[31], 16)) &
    1) ===
  1;

if (import.meta.vitest) {
  const { describe, expect, it } = import.meta.vitest;

  describe("isAlex", () => {
    it("matches the parity of Java's UUID.hashCode()", () => {
      expect(isAlex("069a79f444e94726a5befca90e38aaf5")).toBe(false);
      expect(isAlex("853c80ef3c3749fdaa49938b674adae6")).toBe(true);
      expect(isAlex("00000001000000010000000000000000")).toBe(false);
    });
  });
}
