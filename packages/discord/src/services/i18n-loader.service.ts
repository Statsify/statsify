/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import Backend from "i18next-fs-backend";
import i18next from "i18next";
import { Service } from "typedi";
import { MIN_ABBREVIATED_NUMBER, abbreviationNumber } from "@statsify/util";
import { readdir } from "node:fs/promises";

const DEFAULT_LANGUAGE = "en-US";

@Service()
export class I18nLoaderService {
  #languages: string[] = [];
  #namespaces: string[] = [];

  async init() {
    const languageEntries = await readdir("../../locales", { withFileTypes: true });
    this.#languages = languageEntries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);

    const namespaceEntries = await readdir(`../../locales/${DEFAULT_LANGUAGE}/`, {
      withFileTypes: true,
    });

    this.#namespaces = namespaceEntries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => entry.name.replace(".json", ""));

    await i18next.use(Backend).init({
      backend: {
        loadPath: "../../locales/{{lng}}/{{ns}}.json",
      },
      debug: false,
      fallbackLng: { "es-419": ["es-ES", DEFAULT_LANGUAGE], default: [DEFAULT_LANGUAGE] },
      lng: DEFAULT_LANGUAGE,
      supportedLngs: this.#languages,
      ns: this.#namespaces,
      load: "all",
      preload: this.#languages,
      initAsync: false,
      defaultNS: "default",
      fallbackNS: "untranslated",
      interpolation: {
        escapeValue: false,
      },
    });

    i18next.services.formatter!.add("number", formatNumber);
  }
}

const numberFormats = new Map<string, Intl.NumberFormat>();

function getNumberFormat(lng: string | undefined, digits: number) {
  const key = `${lng}|${digits}`;
  let numberFormat = numberFormats.get(key);

  if (!numberFormat) {
    numberFormat = Intl.NumberFormat(lng, {
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
    });

    numberFormats.set(key, numberFormat);
  }

  return numberFormat;
}

function formatNumber(value: number, lng: string | undefined): string {
  const isAbbreviated = value >= MIN_ABBREVIATED_NUMBER;
  const hasDecimals = isAbbreviated || !Number.isInteger(value);
  const numberFormat = getNumberFormat(lng, hasDecimals ? 2 : 0);

  if (isAbbreviated) {
    const [number, suffix] = abbreviationNumber(value);
    return `${numberFormat.format(number)}${suffix}`;
  }

  return numberFormat.format(value);
}
