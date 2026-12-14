/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { formatRaceTime, formatTime } from "@statsify/util";

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

// `key` names the locale message `errors.parse.<key>`, filled in with `params`
export interface ParseError {
  key: "invalidNumber" | "invalidTime" | "unreachable";
  params: { input: string };
}

const okResult = <T>(value: T): Result<T, never> => ({ ok: true, value });

const fail = (key: ParseError["key"], input: string): Result<never, ParseError> => ({
  ok: false,
  error: { key, params: { input } },
});

export interface Format {
  format(value: number, locale: string): string | number;
  parse(input: string, locale: string): Result<number, ParseError>;
}

const SUFFIXES: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9 };

const separators = new Map<string, { group: string; decimal: string }>();

function getSeparators(locale: string) {
  let found = separators.get(locale);

  if (!found) {
    const parts = new Intl.NumberFormat(locale).formatToParts(1000.5);
    found = {
      group: parts.find((part) => part.type === "group")?.value ?? ",",
      decimal: parts.find((part) => part.type === "decimal")?.value ?? ".",
    };
    separators.set(locale, found);
  }

  return found;
}

export function parseNumber(input: string, locale: string): Result<number, ParseError> {
  const { group, decimal } = getSeparators(locale);
  const search = input.trim().toLowerCase().replaceAll(group, "").replace(decimal, ".");

  const match = /^(\d*\.?\d+)\s*([kmb])?/.exec(search);
  if (!match) return fail("invalidNumber", input);

  const [, number, suffix] = match;
  return okResult(Number(number) * (suffix ? SUFFIXES[suffix] : 1));
}

const MS_PER_UNIT: Record<string, number> = {
  ms: 1,
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

// Reads formatTime or formatRaceTime output, or a time like 1:23.45, back into milliseconds
function parseTime(input: string): Result<number, ParseError> {
  const units = [...input.matchAll(/(\d*\.?\d+)\s*(ms|[dhms])/g)];

  const time =
    units.length > 0
      ? units.reduce((total, [, number, unit]) => total + Number(number) * MS_PER_UNIT[unit], 0)
      : input.split(":").reduce((total, part) => total * 60 + Number(part), 0) * 1000;

  return Number.isNaN(time) ? fail("invalidTime", input) : okResult(Math.round(time));
}

function lowestScore(toSearched: (score: number) => number, searched: number) {
  let low = 0;
  let high = Number.MAX_SAFE_INTEGER;

  if (toSearched(high) < searched) return;

  while (low < high) {
    const mid = low + Math.floor((high - low) / 2);

    if (toSearched(mid) < searched) low = mid + 1;
    else high = mid;
  }

  return low;
}

const time: Format = { format: (value) => formatTime(value), parse: parseTime };
const raceTime: Format = { format: (value) => formatRaceTime(value), parse: parseTime };

// The searched value must never go down as the ranked one goes up, like level for exp
const searchedAs = (toSearched: (score: number) => number, format: Format["format"]): Format => ({
  format,
  parse: (input, locale) => {
    const searched = parseNumber(input, locale);
    if (!searched.ok) return searched;

    const score = lowestScore(toSearched, searched.value);
    return score === undefined ? fail("unreachable", input) : okResult(score);
  },
});

export const formats = { time, raceTime, searchedAs };

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("parseNumber", () => {
    it("should parse a searched number in the searcher's locale", () => {
      expect(parseNumber("10k", "en-US")).toEqual(okResult(10_000));
      expect(parseNumber("1,234.5", "en-US")).toEqual(okResult(1234.5));
      expect(parseNumber("1.234,5", "de")).toEqual(okResult(1234.5));
      expect(parseNumber("wins", "en-US")).toEqual(fail("invalidNumber", "wins"));
    });
  });

  suite("formats", () => {
    it("should parse a time back into milliseconds", () => {
      expect(formats.time.parse("1:23", "en-US")).toEqual(okResult(83_000));
      expect(formats.time.parse("1:2x", "en-US")).toEqual(fail("invalidTime", "1:2x"));
    });

    it("should parse a race time back into the value it formats", () => {
      expect(
        formats.raceTime.parse(String(formats.raceTime.format(12_345, "en-US")), "en-US")
      ).toEqual(okResult(12_345));
    });

    it("should parse a searchedAs value back into its input", () => {
      const level = formats.searchedAs(
        (exp) => Math.min(exp / 100, 10),
        (exp) => `${exp / 100}✫`
      );
      expect(level.parse("5✫", "en-US")).toEqual(okResult(500));
      expect(level.parse("11✫", "en-US")).toEqual(fail("unreachable", "11✫"));
    });
  });
}
