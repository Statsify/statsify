/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { formatTime } from "@statsify/util";
import type { LocalizeFunction } from "@statsify/discord";

export const formatRecordTime = (t: LocalizeFunction, time: number): string =>
  time > 0 ? formatTime(time) : t("stats.notAvailable");

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("formatRecordTime", () => {
    const t: LocalizeFunction = Object.assign((key: unknown) => `${key}`, {
      locale: "en-US",
    });

    it("should show n/a for a missing time", () => {
      expect(formatRecordTime(t, 0)).toBe("stats.notAvailable");
    });

    it("should format a recorded time", () => {
      expect(formatRecordTime(t, 90_000)).toBe("1m, 30s");
    });
  });
}
