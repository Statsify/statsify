/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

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

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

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
}
