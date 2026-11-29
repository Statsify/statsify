/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import i18next, { type Resource, type i18n } from "i18next";
import { DEFAULT_LOCALE } from "./locales";
import { formatNumber } from "@statsify/util/util";

const NAMESPACES = ["site", "default"] as const;

// The bot's word for a stat's label comes first, then the site's own for a stat
// the bot doesn't show.
export const LABEL_NAMESPACES = ["default", "site"] as const;

// The server makes one per request, so visitors never share a language.
export function createI18n(locale: string, resources: Resource): i18n {
  const instance = i18next.createInstance();

  void instance.init({
    lng: locale,
    fallbackLng: DEFAULT_LOCALE,
    resources,
    ns: NAMESPACES,
    defaultNS: "site",
    initAsync: false,
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });

  // The locale files' `{{value, number}}` uses the bot's abbreviated number
  // format.
  instance.services.formatter?.add("number", (value: number, lng) =>
    formatNumber(value, lng),
  );

  return instance;
}
