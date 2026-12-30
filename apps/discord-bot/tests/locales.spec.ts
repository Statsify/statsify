/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

/// <reference types="vite/client" />

import english from "../../../locales/en-US/default.json" with { type: "json" };
import { expect, it, suite } from "vitest";
import { flatten } from "@statsify/util";

const PLACEHOLDER_PADDING = /(?<=\{\{)\s+|\s+(?=\}\})/g;
const PLACEHOLDER_MENTION_OR_COMMAND =
  /<(?!https?:)[^>]+>|\{\{[^}]+\}\}|\$t\([^)]+\)|`\/[a-z][^`]*`/g;
const LINK = /\[[^\]]+\]\(<?(https?:[^)\s>]+)>?\)/g;

const FORMATTING = [
  { name: "bold", pattern: /\*\*(?=\S).+?(?<=\S)\*\*(?!\*)/gs },
  {
    name: "italic",
    pattern: /(?<!\*)\*(?:\*\*)?(?![\s*])(?:[^*]|\*\*)+?(?<!\s)\*(?:\*\*)?(?!\*)/g,
  },
  { name: "italic", pattern: /(?<!\w)_(?:__)?(?![\s_])(?:[^_]|__)+?(?<!\s)_(?:__)?(?!\w)/g },
  { name: "underline", pattern: /__(?=\S).+?(?<=\S)__(?!_)/gs },
  { name: "strikethrough", pattern: /~~.+?~~/gs },
  { name: "spoiler", pattern: /\|\|.+?\|\|/gs },
  { name: "code block", pattern: /```.+?```/gs },
  { name: "code", pattern: /(?<!`)(`{1,2})[^`]+\1(?!`)/g },
  { name: "link without a preview", pattern: /\]\(<[^)\s>]+>\)/g },
  { name: "heading", pattern: /^[> ]*#{1,3} /gm },
  { name: "subtext", pattern: /^[> ]*-# /gm },
  { name: "list", pattern: /^[> ]*(?:[*-]|\d+\.) /gm },
  { name: "quote", pattern: /^>{1,3} /gm },
  { name: "line break", pattern: /\n/g },
  { name: "emoji", pattern: /\p{RGI_Emoji}/gv },
];

const locales = import.meta.glob<typeof english>("../../../locales/*/default.json", {
  eager: true,
  import: "default",
});

function getParts(text: string) {
  const trimmed = text.replaceAll(PLACEHOLDER_PADDING, "");

  return [
    ...new Set(trimmed.match(PLACEHOLDER_MENTION_OR_COMMAND)),
    ...Array.from(trimmed.matchAll(LINK), ([, url]) => url),
    ...FORMATTING.flatMap(({ name, pattern }) => Array.from(trimmed.matchAll(pattern), () => name)),
  ];
}

function getMissing(source: string, translation: string) {
  const missing = getParts(source);

  for (const part of getParts(translation)) {
    const index = missing.indexOf(part);
    if (index !== -1) missing.splice(index, 1);
  }

  return missing;
}

suite("locales", () => {
  it.each(Object.entries(locales))("should keep links and formatting in %s", (_, locale) => {
    const translations = flatten(locale);

    const missing = Object.entries<string>(flatten(english))
      .map(([key, text]) => ({ key, missing: getMissing(text, translations[key] ?? text) }))
      .filter(({ missing }) => missing.length > 0);

    expect(missing).toEqual([]);
  });
});
