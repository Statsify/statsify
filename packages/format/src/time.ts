/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

interface FormatTimeOptions {
  /**
   * Whether or not to use `s`, `m`, `h`, `d` or `seconds`, `minutes`, `hours`, `days`
   * @default true
   */
  short?: boolean;

  /**
   * How many units to display
   * @default 2
   *
   * @example
   * ```ts
   * formatTime(90060000 , { short: true, units: 1 })
   * // => 1d
   * ```
   *@example
   * ```ts
   * formatTime(90060000 , { short: true, units: 2 })
   * // => 1d 1h
   *```
   */
  entries?: number;
}

const MS = 1000;
const SECONDS = 60;
const MINUTES = 60;
const HOURS = 24;
const MONTHS = 30;
const YEARS = 12;

// Format milliseconds to a human readable string
export const formatTime = (
  timeMs: number,
  { short = true, entries = 2 }: FormatTimeOptions = {}
): string => {
  if (timeMs < MS) return `${timeMs}${short ? "ms" : " milliseconds"}`;

  const seconds = Math.floor(timeMs / MS);
  const minutes = Math.floor(seconds / SECONDS);
  const hours = Math.floor(minutes / MINUTES);
  const days = Math.floor(hours / HOURS);
  const months = Math.floor(days / MONTHS);
  const years = Math.floor(months / YEARS);

  const time = [
    { value: years, short: "y", long: "year" },
    { value: months % YEARS, short: "mo", long: "month" },
    { value: days % MONTHS, short: "d", long: "day" },
    { value: hours % HOURS, short: "h", long: "hour" },
    { value: minutes % MINUTES, short: "m", long: "minute" },
    { value: seconds % SECONDS, short: "s", long: "second" },
    { value: timeMs - seconds * MS, short: "ms", long: "millisecond" },
  ];

  return time
    .filter(({ value }) => value > 0)
    .map(
      (unit) => `${unit.value}${short ? unit.short : ` ${unit.long}${unit.value > 1 ? "s" : ""}`}`
    )
    .splice(0, entries)
    .join(", ");
};

export const formatRaceTime = (timeMs: number) => `${(timeMs / 1000).toFixed(3)}s`;

export const formatRecordTime = (timeMs: number) => (timeMs ? formatTime(timeMs) : "N/A");

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("formatTime", () => {
    it("should format time", () => {
      const milliseconds = 500;
      const second = 1000;
      const minute = 60 * second;
      const hour = 60 * minute;
      const day = 24 * hour;

      expect(formatTime(0, { short: false, entries: 4 })).toBe("0 milliseconds");
      expect(formatTime(second, { short: false, entries: 4 })).toBe("1 second");
      expect(formatTime(second + milliseconds, { short: false, entries: 4 })).toBe(
        "1 second, 500 milliseconds"
      );
      expect(formatTime(second * 2, { short: false, entries: 4 })).toBe("2 seconds");
      expect(formatTime(minute, { short: false, entries: 4 })).toBe("1 minute");
      expect(formatTime(hour, { short: false, entries: 4 })).toBe("1 hour");
      expect(formatTime(day, { short: false, entries: 4 })).toBe("1 day");
      expect(formatTime(day + hour + minute + second, { short: false, entries: 4 })).toBe(
        "1 day, 1 hour, 1 minute, 1 second"
      );
      expect(
        formatTime((day + hour + minute + second) * 2, {
          short: false,
          entries: 4,
        })
      ).toBe("2 days, 2 hours, 2 minutes, 2 seconds");

      expect(formatTime(0, { short: true, entries: 4 })).toBe("0ms");
      expect(formatTime(second, { short: true, entries: 4 })).toBe("1s");
      expect(formatTime(second * 2, { short: true, entries: 4 })).toBe("2s");
      expect(formatTime(minute, { short: true, entries: 4 })).toBe("1m");
      expect(formatTime(hour, { short: true, entries: 4 })).toBe("1h");
      expect(formatTime(day, { short: true, entries: 4 })).toBe("1d");
      expect(formatTime(day + hour + minute + second, { short: true, entries: 4 })).toBe(
        "1d, 1h, 1m, 1s"
      );
      expect(
        formatTime((day + hour + minute + second) * 2, {
          short: true,
          entries: 4,
        })
      ).toBe("2d, 2h, 2m, 2s");
      expect(
        formatTime((day + hour + minute + second) * 2, {
          short: true,
          entries: 2,
        })
      ).toBe("2d, 2h");
    });
  });
}
