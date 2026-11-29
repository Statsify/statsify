/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

/**
 * A moment to the minute in the zone `Intl` runs in, the browser's own after
 * mount: "Saturday, October 24, 2026 at 8:30
 * PM EDT", or with `short` "Sat, Oct 24, 2026, 8:30 PM EDT". Its own fields,
 * since `dateStyle` can't take `timeZoneName`.
 */
export function fullDate(ms: number, locale?: string, short = false): string {
  const name = short ? "short" : "long";
  return new Intl.DateTimeFormat(locale, {
    weekday: name,
    month: name,
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(ms);
}

// A login date in the zone `Intl` runs in: "10/24/26, 8:30 PM EDT".
export function shortDate(ms: number, locale?: string): string {
  return new Intl.DateTimeFormat(locale, {
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(ms);
}

export function getUtcDateFormat(locale: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatCountdown(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}`
    : `${minutes}:${rest}`;
}

// The clock script runs this function's source, so it can't use module state.
export function createRelativeTime() {
  const formats = new Map<string, Intl.RelativeTimeFormat>();

  /**
   * How long ago `then` was, in the locale's words ("3 hours ago", "last
   * month", "11 years ago"; "3h ago" with `style`
   * narrow). Days up to 25, months up to 10, then years, so it never says "12
   * months ago".
   */
  return function relativeTime(
    then: number,
    now: number,
    locale?: string,
    { style = "long" }: { style?: Intl.RelativeTimeFormatStyle } = {},
  ): string {
    const key = `${locale}|${style}`;
    let format = formats.get(key);
    if (!format)
      formats.set(
        key,
        (format = new Intl.RelativeTimeFormat(locale, {
          numeric: "auto",
          style,
        })),
      );
    // A visitor's clock behind the server's would put `then` ahead of `now`
    // ("in 8 seconds").
    const seconds = Math.round(Math.min(0, then - now) / 1000);
    const magnitude = Math.abs(seconds);
    const days = seconds / 86_400;

    if (magnitude < 60) return format.format(seconds, "second");
    if (magnitude < 3600)
      return format.format(Math.round(seconds / 60), "minute");
    if (magnitude < 86_400)
      return format.format(Math.round(seconds / 3600), "hour");
    if (magnitude < 26 * 86_400) return format.format(Math.round(days), "day");
    if (magnitude < 320 * 86_400)
      return format.format(Math.round(days / 30.4375), "month");
    return format.format(Math.round(days / 365.25), "year");
  };
}

export const relativeTime = createRelativeTime();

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

  suite("relativeTime", () => {
    it("should round to the largest unit, up to years", () => {
      const now = Date.UTC(2026, 9, 24);
      expect(relativeTime(now - 3 * 3_600_000, now, "en-US")).toBe(
        "3 hours ago",
      );
      expect(relativeTime(now - 25 * 86_400_000, now, "en-US")).toBe(
        "25 days ago",
      );
      expect(relativeTime(now - 364 * 86_400_000, now, "en-US")).toBe(
        "last year",
      );
      expect(relativeTime(Date.UTC(2015, 10, 6), now, "en-US")).toBe(
        "11 years ago",
      );
    });
  });
}
