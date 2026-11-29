/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import i18next from "i18next";
import { createLocalizeFunction, formatInterpolation } from "../localize.js";
import { readFile } from "node:fs/promises";
import type { LocalizeFunction } from "../types.js";

// Relative to the app's working directory, like the bot's.
const LOCALES = "../../locales";
const LANGUAGE = "en-US";

let localizer: Promise<LocalizeFunction> | undefined;

// The site ships only English, so its cards are English too.
export function getLocalizeFunction(): Promise<LocalizeFunction> {
  localizer ??= create();
  return localizer;
}

async function create(): Promise<LocalizeFunction> {
  const file = await readFile(`${LOCALES}/${LANGUAGE}/default.json`, "utf8");
  const instance = i18next.createInstance();

  await instance.init({
    lng: LANGUAGE,
    resources: { [LANGUAGE]: { default: JSON.parse(file) } },
    ns: ["default"],
    defaultNS: "default",
    initImmediate: false,
    interpolation: {
      escapeValue: false,
      format: formatInterpolation,
    },
  });

  return createLocalizeFunction(instance.getFixedT(LANGUAGE), LANGUAGE);
}
