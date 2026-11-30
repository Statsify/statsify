/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export const noop = <T>() => null as unknown as T;

/**
 * @description Finds the element in the array where the `score` value is is greater than the `req` value but less than the next `req`.
 * @param data An array of objects with a `req` property
 * @param score The value to compare against
 * @returns The index of the element that meets the condition
 */
export const findScoreIndex = <T extends { req: number }>(
  data: T[],
  score = 0
): number =>
  data.findIndex(
    ({ req }, index, arr) =>
      score >= req &&
      ((arr[index + 1] && score < arr[index + 1].req) || !arr[index + 1])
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

/**
 *
 * @param value any sort of value
 * @returns Whether or not the value is an object, not null and is not an array
 */
export const isObject = (value: any): value is object =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const romanNumeral = (num: number): string => {
  const digits = [...String(num)];
  const key = [
    "",
    "C",
    "CC",
    "CCC",
    "CD",
    "D",
    "DC",
    "DCC",
    "DCCC",
    "CM",
    "",
    "X",
    "XX",
    "XXX",
    "XL",
    "L",
    "LX",
    "LXX",
    "LXXX",
    "XC",
    "",
    "I",
    "II",
    "III",
    "IV",
    "V",
    "VI",
    "VII",
    "VIII",
    "IX",
  ];

  let roman = "";
  let i = 3;

  while (i--) roman = (key[+digits.pop()! + i * 10] ?? "") + roman;

  return Array.from({ length: +digits.join("") + 1 }).join("M") + roman;
};

export const prettify = (s: string): string => {
  let formatted = s;
  
  if (/[a-z]/gi.test(formatted) && formatted === formatted.toUpperCase()) {
    formatted = formatted.toLowerCase();
  }

  // Convert camelCase to Snake_Case (if applicable)
  if (!["_", " "].some((l) => s.includes(l))) {
    formatted =
      formatted.charAt(0).toLowerCase() +
      formatted.slice(1).replaceAll(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
  }

  // Convert snake_case to Title Case
  return formatted
    .replaceAll("_", " ")
    .replaceAll(
      /\w\S*/g,
      (t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()
    );
};

export const removeFormatting = (s: string): string =>
  s.replaceAll(/§#([A-Fa-f0-9]{6})|§\^\d+(?:\.\d+)?\^|§./gm, "");

export const UUID_PATTERN = /^[\da-f]{32}$|^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export const isUuid = (tag: string): boolean => UUID_PATTERN.test(tag);

export const normalizeUuid = (uuid: string): string => uuid.replaceAll("-", "").toLowerCase();

export interface FormatTimeOptions {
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
      (unit) =>
        `${unit.value}${short ? unit.short : ` ${unit.long}${unit.value > 1 ? "s" : ""}`}`
    )
    .splice(0, entries)
    .join(", ");
};

export const relativeTime = (time: number) =>
  `${formatTime(Date.now() - time)} ago`;

export const formatRaceTime = (timeMs: number) =>
  `${(timeMs / 1000).toFixed(3)}s`;

export const formatRecordTime = (timeMs: number) =>
  timeMs ? formatTime(timeMs) : "N/A";

// The contract rejects NaN, so a value the schema couldn't work out reads as 0.
export const toFinite = (value: number) =>
  Number.isFinite(value) ? value : 0;

export interface LevelProgression {
  current: number;
  max?: number;
  percent: number;
}

// MAXED, as on the card, at the last level and past a max, which Hypixel keeps
// counting beyond (a Murder Mystery knife at 942 of 500).
export const levelProgression = ({
  current,
  max = 0,
  percent,
}: LevelProgression): LevelProgression => {
  if (!toFinite(max) || toFinite(current) >= max) {
    return { current: toFinite(current), percent: 1 };
  }

  return {
    current: toFinite(current),
    max,
    percent: Math.min(1, Math.max(0, toFinite(percent))),
  };
};

// A hidden winstreak reads back as 0, and one win is already a streak of one.
export const winstreaksHidden = ({
  wins,
  bestWinstreak,
}: {
  wins: number;
  bestWinstreak: number;
}) => wins > 0 && !bestWinstreak;

export const abbreviationNumber = (
  num: number,
  decimals = 2
): [num: number, suffix: string] => {
  const abbreviation = ["", "K", "M", "B", "T"];
  const base = Math.floor(num === 0 ? 0 : Math.log(num) / Math.log(1000));
  const shiftDecimal = 10 ** decimals;
  return [
    +(
      Math.floor((num / Math.pow(1000, base)) * shiftDecimal) / shiftDecimal
    ).toFixed(decimals),
    abbreviation[base],
  ];
};

const numberFormats = new Map<string, Intl.NumberFormat>();

const getNumberFormat = (
  locale: string | undefined,
  digits: number,
  minimumDigits = digits
) => {
  const key = `${locale}|${digits}|${minimumDigits}`;
  let numberFormat = numberFormats.get(key);

  if (!numberFormat) {
    numberFormat = Intl.NumberFormat(locale, {
      maximumFractionDigits: digits,
      minimumFractionDigits: minimumDigits,
    });

    numberFormats.set(key, numberFormat);
  }

  return numberFormat;
};

/**
 * The bot's number format: thousands separators for the locale, two decimals for fractions,
 * and an abbreviated form (`1.23M`) from a million up. `trim` prints only the decimals a
 * number has, as the bot does for Quake's Trigger.
 */
export const formatNumber = (
  value: number,
  locale?: string,
  trim = false
): string => {
  const hasDecimals = value >= 1_000_000 || !Number.isInteger(+value);
  const digits = hasDecimals ? 2 : 0;
  const numberFormat = getNumberFormat(locale, digits, trim ? 0 : digits);

  if (value >= 1_000_000) {
    const [number, suffix] = abbreviationNumber(value);
    return `${numberFormat.format(number)}${suffix}`;
  }

  return numberFormat.format(value);
};

export const exactNumber = (value: number, locale?: string): string | undefined =>
  value < 1_000_000 ? undefined : getNumberFormat(locale, 2, 0).format(value);

export const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

export const arrayGroup = <T extends Array<any> | string>(
  arr: T,
  groupSize: number
): T[] =>
  Array.from({ length: Math.ceil(arr.length / groupSize) }, (_, i) =>
    arr.slice(i * groupSize, (i + 1) * groupSize)
  ) as T[];

export const wordGroup = (
  input: string,
  wordCount: number,
  list: string[] = []
): string[] => {
  const size = wordCount * 5;

  if (input.length <= size) {
    list.push(input);
    return list;
  }

  let line = input.slice(0, Math.max(0, size));

  const lastSpaceRgx = /\s(?!.*\s)/;
  const index = line.search(lastSpaceRgx) + 1;
  let nextIndex = size;

  if (index > 0) {
    line = line.slice(0, Math.max(0, index));
    nextIndex = index;
  }

  list.push(line);

  return wordGroup(input.slice(Math.max(0, nextIndex)), wordCount, list);
};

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

  suite("isObject", () => {
    it("returns true for objects", () => {
      expect(isObject({})).toBe(true);
      expect(isObject({ a: 1 })).toBe(true);
    });

    it("returns false for null", () => {
      expect(isObject(null)).toBe(false);
    });

    it("returns false for arrays", () => {
      expect(isObject([])).toBe(false);
      expect(isObject([1, 2, 3])).toBe(false);
    });

    it("returns false for other types", () => {
      expect(isObject(undefined)).toBe(false);
      expect(isObject(1)).toBe(false);
      expect(isObject("hello")).toBe(false);
    });
  });

  suite("romanNumeral", () => {
    it("should give the correct roman numeral", () => {
      expect(romanNumeral(-1)).toBe("I");
      expect(romanNumeral(1)).toBe("I");
      expect(romanNumeral(4)).toBe("IV");
      expect(romanNumeral(5)).toBe("V");
      expect(romanNumeral(6)).toBe("VI");
      expect(romanNumeral(50)).toBe("L");
      expect(romanNumeral(100)).toBe("C");
      expect(romanNumeral(99_999)).toBe(
        "MMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMCMXCIX"
      );
    });
  });

  suite("prettify", () => {
    it("should format the string in a nice way", () => {
      expect(prettify("normal")).toBe("Normal");
      expect(prettify("two words")).toBe("Two Words");
      expect(prettify("snake_case")).toBe("Snake Case");
      expect(prettify("double__snake__case")).toBe("Double  Snake  Case");
      expect(prettify("switchy_Snake_Case")).toBe("Switchy Snake Case");
      expect(prettify("CAPS_SNAKE_CASE")).toBe("Caps Snake Case");
      expect(prettify("camelCase")).toBe("Camel Case");
      expect(prettify("Pascal Case")).toBe("Pascal Case");
      expect(prettify("sTuDlY cAPs")).toBe("Studly Caps");
    });
  });

  suite("removeFormatting", () => {
    it("should remove formatting", () => {
      expect(removeFormatting("§ahello§r world")).toBe("hello world");
      expect(removeFormatting("hello world")).toBe("hello world");
      expect(removeFormatting("§#FF55aa§^3^Big§r §ltext§^1.5^!")).toBe("Big text!");
    });
  });

  suite("isUuid", () => {
    it("takes 32 hex digits, dashed or not, in any case, and nothing else", () => {
      expect(isUuid("069a79f444e94726a5befca90e38aaf5")).toBe(true);
      expect(isUuid("069A79F4-44E9-4726-A5BE-FCA90E38AAF5")).toBe(true);
      expect(isUuid("069a79f444e94726a5befca90e38aaf")).toBe(false);
      expect(isUuid("Notch_Is_A_Long_Name")).toBe(false);
      expect(normalizeUuid("069A79F4-44E9-4726-A5BE-FCA90E38AAF5")).toBe(
        "069a79f444e94726a5befca90e38aaf5"
      );
    });
  });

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

  suite("exactNumber", () => {
    it("should spell out exactly the numbers formatNumber shortens", () => {
      expect(exactNumber(999_999, "en-US")).toBeUndefined();
      expect(exactNumber(1_000_000, "en-US")).toBe("1,000,000");
      expect(exactNumber(1_234_567.891, "en-US")).toBe("1,234,567.89");
    });
  });

  suite("levelProgression", () => {
    it("should show a level past its max, or with no max, as maxed", () => {
      const knife = { current: 942, max: 500, percent: 1.88 };
      expect(levelProgression(knife)).toEqual({ current: 942, percent: 1 });
      const maxed = { current: 5, percent: 1 };
      expect(levelProgression({ current: 5, max: 0, percent: 0 })).toEqual(maxed);
      expect(levelProgression({ current: 5, percent: 0.5 })).toEqual(maxed);
    });

    it("should read a NaN as 0 and keep the bar within 0 to 1", () => {
      const progression = { current: Number.NaN, max: 10, percent: Number.NaN };
      expect(levelProgression(progression)).toEqual({ current: 0, max: 10, percent: 0 });
    });
  });

  suite("formatTime", () => {
    it("should format time", () => {
      const milliseconds = 500;
      const second = 1000;
      const minute = 60 * second;
      const hour = 60 * minute;
      const day = 24 * hour;

      expect(formatTime(0, { short: false, entries: 4 })).toBe(
        "0 milliseconds"
      );
      expect(formatTime(second, { short: false, entries: 4 })).toBe("1 second");
      expect(
        formatTime(second + milliseconds, { short: false, entries: 4 })
      ).toBe("1 second, 500 milliseconds");
      expect(formatTime(second * 2, { short: false, entries: 4 })).toBe(
        "2 seconds"
      );
      expect(formatTime(minute, { short: false, entries: 4 })).toBe("1 minute");
      expect(formatTime(hour, { short: false, entries: 4 })).toBe("1 hour");
      expect(formatTime(day, { short: false, entries: 4 })).toBe("1 day");
      expect(
        formatTime(day + hour + minute + second, { short: false, entries: 4 })
      ).toBe("1 day, 1 hour, 1 minute, 1 second");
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
      expect(
        formatTime(day + hour + minute + second, { short: true, entries: 4 })
      ).toBe("1d, 1h, 1m, 1s");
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
