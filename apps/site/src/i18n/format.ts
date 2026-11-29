/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export function formatCountdown(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}`
    : `${minutes}:${rest}`;
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("formatCountdown", () => {
    it("should show m:ss, and hours once there are any", () => {
      expect(formatCountdown(0)).toBe("0:00");
      expect(formatCountdown(59.2)).toBe("1:00");
      expect(formatCountdown(3599)).toBe("59:59");
      expect(formatCountdown(21_536)).toBe("5:58:56");
    });
  });
}
