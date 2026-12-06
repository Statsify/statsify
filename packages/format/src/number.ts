/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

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

export const abbreviationNumber = (num: number, decimals = 2): [num: number, suffix: string] => {
  const abbreviation = ["", "K", "M", "B", "T"];
  const base = Math.floor(num === 0 ? 0 : Math.log(num) / Math.log(1000));
  const shiftDecimal = 10 ** decimals;
  return [
    +(Math.floor((num / Math.pow(1000, base)) * shiftDecimal) / shiftDecimal).toFixed(decimals),
    abbreviation[base],
  ];
};

export const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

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
}
