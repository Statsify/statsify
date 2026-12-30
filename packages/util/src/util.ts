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

/**
 *
 * @param value any sort of value
 * @returns Whether or not the value is an object, not null and is not an array
 */
export const isObject = (value: any): value is object =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const ROMAN_ONES = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
const ROMAN_TENS = ["", "X", "XX", "XXX", "XL", "L", "LX", "LXX", "LXXX", "XC"];
const ROMAN_HUNDREDS = ["", "C", "CC", "CCC", "CD", "D", "DC", "DCC", "DCCC", "CM"];

export const romanNumeral = (num: number): string => {
  if (num < 1 || !Number.isInteger(num)) return "";

  return (
    "M".repeat(Math.floor(num / 1000)) +
    ROMAN_HUNDREDS[Math.floor((num % 1000) / 100)] +
    ROMAN_TENS[Math.floor((num % 100) / 10)] +
    ROMAN_ONES[num % 10]
  );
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
    .replaceAll(/\w\S*/g, (t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());
};

export const removeFormatting = (s: string): string => s.replaceAll(/§#([A-Fa-f0-9]{6})|§./gm, "");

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

const DEFAULT_TIME_ENTRIES = 2;

// Format milliseconds to a human readable string
export const formatTime = (
  timeMs: number,
  { short = true, entries = DEFAULT_TIME_ENTRIES }: FormatTimeOptions = {}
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

export const relativeTime = (time: number) => `${formatTime(Date.now() - time)} ago`;

export const formatRaceTime = (timeMs: number) => `${(timeMs / 1000).toFixed(3)}s`;

const NUMBER_SUFFIX_EXPONENTS: Record<string, number> = { k: 3, m: 6, b: 9 };

const normalizeNumber = (input: string) => {
  const number = input.replaceAll(/[\s'’]/g, "");
  const lastSeparatorIndex = Math.max(number.lastIndexOf("."), number.lastIndexOf(","));

  if (lastSeparatorIndex === -1) return number;

  const separator = number[lastSeparatorIndex];
  const isOnlySeparatorKind = !number.includes(separator === "." ? "," : ".");
  const isRepeated = number.indexOf(separator) !== lastSeparatorIndex;

  const isThousands = /^[1-9]\d{0,2}[.,]\d{3}$/.test(number);

  if (isOnlySeparatorKind && (isRepeated || isThousands)) return number.replaceAll(separator, "");

  const integer = number.slice(0, lastSeparatorIndex).replaceAll(/[.,]/g, "");

  return `${integer}.${number.slice(lastSeparatorIndex + 1)}`;
};

const DOT_DECIMAL_REGEX = /^\d*\.\d+$/;

const normalizeAmount = (input: string) =>
  DOT_DECIMAL_REGEX.test(input) ? input : normalizeNumber(input);

export const parseNumber = (input: string) => {
  const suffix = /[kmb]$/.exec(input)?.[0];
  const number = suffix ? normalizeAmount(input.slice(0, -1)) : normalizeNumber(input);

  if (!/^\d*\.?\d+$/.test(number)) return Number.NaN;

  return Number(`${number}e${suffix ? NUMBER_SUFFIX_EXPONENTS[suffix] : 0}`);
};

const TIME_UNITS = [
  { size: 1, names: ["ms", "millisecond", "milliseconds"] },
  { size: MS, names: ["s", "sec", "secs", "second", "seconds"] },
  { size: MS * SECONDS, names: ["m", "min", "mins", "minute", "minutes"] },
  { size: MS * SECONDS * MINUTES, names: ["h", "hr", "hrs", "hour", "hours"] },
  { size: MS * SECONDS * MINUTES * HOURS, names: ["d", "day", "days"] },
  { size: MS * SECONDS * MINUTES * HOURS * MONTHS, names: ["mo", "month", "months"] },
  {
    size: MS * SECONDS * MINUTES * HOURS * MONTHS * YEARS,
    names: ["y", "yr", "yrs", "year", "years"],
  },
] as const;

const TIME_UNIT_SIZES: Record<string, number> = Object.fromEntries(
  TIME_UNITS.flatMap(({ size, names }) => names.map((name) => [name, size] as const))
);

const CLOCK_TIME_REGEX = /^(?:\d+:)*\d*[.,]?\d+$/;
const TIME_PART_REGEX = new RegExp(
  String.raw`(\.?(?:\d+[.,])*\d+)\s*(${Object.keys(TIME_UNIT_SIZES).join("|")})(?![a-z])`,
  "g"
);
const TIME_PART_SEPARATOR_REGEX = /^[\s,]*$/;

export const parseTime = (input: string) => {
  if (CLOCK_TIME_REGEX.test(input)) {
    const seconds = input
      .replace(",", ".")
      .split(":")
      .reduce((total, part) => total * 60 + Number(part), 0);

    return Math.round(seconds * MS);
  }

  const parts = [...input.matchAll(TIME_PART_REGEX)];
  const rest = input.replaceAll(TIME_PART_REGEX, "");

  if (parts.length === 0 || !TIME_PART_SEPARATOR_REGEX.test(rest)) return Number.NaN;

  const time = parts.reduce(
    (total, [, number, unit]) => total + Number(normalizeAmount(number)) * TIME_UNIT_SIZES[unit],
    0
  );

  return Math.round(time);
};

export const getTimePrecision = (timeMs: number) => {
  let remaining = timeMs;

  const units = TIME_UNITS.toReversed().filter(({ size }) => {
    const isShown = remaining >= size;
    remaining %= size;
    return isShown;
  });

  return units.length === DEFAULT_TIME_ENTRIES ? units.at(-1)!.size : 1;
};

const LEVEL_DECORATION_REGEX = /[[\]\p{S}\p{M}]/gu;

// The search only works if `getLevel` never drops as the exp rises
export const createLevelParser = (getLevel: (exp: number) => number) => (input: string) => {
  const level = parseNumber(input.replaceAll(LEVEL_DECORATION_REGEX, ""));
  let low = 0;
  let high = Number.MAX_SAFE_INTEGER;

  if (Number.isNaN(level) || getLevel(high) < level) return Number.NaN;

  const isWholeLevel = Number.isInteger(level);

  while (low < high) {
    const mid = low + Math.floor((high - low) / 2);
    const midLevel = getLevel(mid);

    if ((isWholeLevel ? Math.floor(midLevel) : midLevel) <= level) low = mid + 1;
    else high = mid;
  }

  return low - 1;
};

export const formatRecordTime = (timeMs: number) => (timeMs ? formatTime(timeMs) : "N/A");

export const abbreviationNumber = (num: number, decimals = 2): [num: number, suffix: string] => {
  const abbreviation = ["", "K", "M", "B", "T"];
  const base = Math.floor(num === 0 ? 0 : Math.log(num) / Math.log(1000));
  const shiftDecimal = 10 ** decimals;
  return [
    +(Math.floor((num / Math.pow(1000, base)) * shiftDecimal) / shiftDecimal).toFixed(decimals),
    abbreviation[base],
  ];
};

export const MIN_ABBREVIATED_NUMBER = 1_000_000;

export const getNumberPrecision = (number: number) =>
  number < MIN_ABBREVIATED_NUMBER ? 1 : 1000 ** Math.floor(Math.log10(number) / 3) / 100;

export const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

export const arrayGroup = <T extends Array<any> | string>(arr: T, groupSize: number): T[] =>
  Array.from({ length: Math.ceil(arr.length / groupSize) }, (_, i) =>
    arr.slice(i * groupSize, (i + 1) * groupSize)
  ) as T[];

export const wordGroup = (input: string, wordCount: number, list: string[] = []): string[] => {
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
    });
  });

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

  suite("parseNumber", () => {
    it("should read shortened numbers", () => {
      expect(parseNumber("1.5k")).toBe(1500);
      expect(parseNumber("10 k")).toBe(10_000);
      expect(parseNumber("4.02k")).toBe(4020);
      expect(parseNumber("1,50m")).toBe(1_500_000);
      expect(parseNumber("1.234m")).toBe(1_234_000);
      expect(parseNumber("1,500k")).toBe(1_500_000);
    });

    it("should read numbers the way every locale prints them", () => {
      expect(parseNumber("10,000")).toBe(10_000);
      expect(parseNumber("10.000")).toBe(10_000);
      expect(parseNumber("10 000")).toBe(10_000);
      expect(parseNumber("1.234.567")).toBe(1_234_567);
      expect(parseNumber("2,50")).toBe(2.5);
      expect(parseNumber("0.125")).toBe(0.125);
      expect(parseNumber("0,125")).toBe(0.125);
      expect(parseNumber("1.234,5")).toBe(1234.5);
      expect(parseNumber("1,234.5")).toBe(1234.5);
    });

    it("should return NaN for unreadable input", () => {
      expect(parseNumber("wins")).toBeNaN();
      expect(parseNumber("1e5")).toBeNaN();
      expect(parseNumber("10abc")).toBeNaN();
      expect(parseNumber("k")).toBeNaN();
      expect(parseNumber("")).toBeNaN();
    });
  });

  suite("parseTime", () => {
    it("should read clock times", () => {
      expect(parseTime("1:23.45")).toBe(83_450);
      expect(parseTime("1:23,45")).toBe(83_450);
      expect(parseTime("1:23,450")).toBe(83_450);
    });

    it("should read time units by name", () => {
      expect(parseTime("5d, 3h")).toBe(442_800_000);
      expect(parseTime("2 hours")).toBe(7_200_000);
      expect(parseTime("5min")).toBe(300_000);
      expect(parseTime("100 milliseconds")).toBe(100);
      expect(parseTime("1 hour 30 minutes")).toBe(5_400_000);
      expect(parseTime("1hr")).toBe(3_600_000);
    });

    it("should read three digits after a comma as thousands", () => {
      expect(parseTime("83.450s")).toBe(83_450);
      expect(parseTime("83,450s")).toBe(83_450_000);
      expect(parseTime("0,125s")).toBe(125);
      expect(parseTime("1,500h")).toBe(5_400_000_000);
    });

    it("should return NaN for unreadable input", () => {
      expect(parseTime("1:23s")).toBeNaN();
      expect(parseTime("1h30")).toBeNaN();
      expect(parseTime("5 parsecs")).toBeNaN();
      expect(parseTime("")).toBeNaN();
    });
  });

  suite("createLevelParser", () => {
    const parseLevel = createLevelParser((exp) => Math.min(Math.floor(exp / 50) / 2, 50));

    it("should return the highest exp at a level", () => {
      expect(parseLevel("5")).toBe(599);
      expect(parseLevel("2.5")).toBe(299);
      expect(parseLevel("49✫")).toBe(4999);
      expect(parseLevel("[49✫]")).toBe(4999);
      expect(parseLevel("49⭐️")).toBe(4999);
      expect(parseLevel("50")).toBeGreaterThan(5000);
    });

    it("should return NaN past the max level or for unreadable input", () => {
      expect(parseLevel("51")).toBeNaN();
      expect(parseLevel("level")).toBeNaN();
    });
  });
}
