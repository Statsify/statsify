/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { abbreviationNumber } from "@statsify/util/util";

const numberFormats = new Map<string, Intl.NumberFormat>();

// Making a format costs far more than using one, and a page formats hundreds.
function numberFormat(locale: string | undefined, maximumFractionDigits: number, minimumFractionDigits?: number) {
  const key = `${locale}|${maximumFractionDigits}|${minimumFractionDigits}`;
  let format = numberFormats.get(key);
  if (!format) numberFormats.set(key, (format = Intl.NumberFormat(locale, { maximumFractionDigits, minimumFractionDigits })));
  return format;
}

// The bot formats numbers the same way, in i18n-loader.service.ts.
// `trim` prints only the decimals a number has, as the bot does for Quake's Trigger.
export function formatNumber(value: number, locale?: string, trim = false): string {
  const hasDecimals = value >= 1_000_000 || !Number.isInteger(value);
  const digits = hasDecimals ? 2 : 0;
  const format = numberFormat(locale, digits, trim ? 0 : digits);

  if (value >= 1_000_000) {
    const [number, suffix] = abbreviationNumber(value);
    return `${format.format(number)}${suffix}`;
  }

  return format.format(value);
}

/** A countdown as `m:ss`, or `h:mm:ss` from an hour up. */
export function formatCountdown(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("formatNumber", () => {
    it("should match the bot's number format", () => {
      expect(formatNumber(0, "en-US")).toBe("0");
      expect(formatNumber(1234, "en-US")).toBe("1,234");
      expect(formatNumber(12.5, "en-US")).toBe("12.50");
      expect(formatNumber(1_234_567, "en-US")).toBe("1.23M");
      expect(formatNumber(2_500_000_000, "en-US")).toBe("2.50B");
      expect(formatNumber(1234, "de")).toBe("1.234");
      expect(formatNumber(1.3, "en-US", true)).toBe("1.3");
      expect(formatNumber(0.85, "en-US", true)).toBe("0.85");
    });
  });

  suite("formatCountdown", () => {
    it("should show m:ss, and hours once there are any", () => {
      expect(formatCountdown(0)).toBe("0:00");
      expect(formatCountdown(59.2)).toBe("1:00");
      expect(formatCountdown(3599)).toBe("59:59");
      expect(formatCountdown(21_536)).toBe("5:58:56");
    });
  });
}
