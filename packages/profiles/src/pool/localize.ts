/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import i18next from "i18next";
import { createLocalizeFunction } from "../localize.js";
import { formatNumber } from "@statsify/util";
import { readFile } from "node:fs/promises";
import type { LocalizeFunction } from "../types.js";

// Relative to the app's working directory, like the bot's.
const LOCALES = "../../locales";
const LANGUAGE = "en-US";
// The bot's namespaces: `number` and other shared strings live in untranslated.json.
const NAMESPACES = ["default", "untranslated"];

let localizer: Promise<LocalizeFunction> | undefined;

// The site ships only English, so its cards are English too.
export function getLocalizeFunction(): Promise<LocalizeFunction> {
  localizer ??= create();
  return localizer;
}

async function create(): Promise<LocalizeFunction> {
  const [defaults, untranslated] = await Promise.all(
    NAMESPACES.map((ns) => readFile(`${LOCALES}/${LANGUAGE}/${ns}.json`, "utf8"))
  );
  const instance = i18next.createInstance();

  await instance.init({
    lng: LANGUAGE,
    resources: {
      [LANGUAGE]: { default: JSON.parse(defaults), untranslated: JSON.parse(untranslated) },
    },
    ns: NAMESPACES,
    defaultNS: "default",
    fallbackNS: "untranslated",
    initAsync: false,
    interpolation: {
      escapeValue: false,
    },
  });

  // i18next passes its options third, which formatNumber would read as `trim`.
  instance.services.formatter!.add("number", (value, lng) => formatNumber(value, lng));

  return createLocalizeFunction(instance.getFixedT(LANGUAGE), LANGUAGE);
}
