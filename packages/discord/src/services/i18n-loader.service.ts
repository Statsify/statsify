/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import Backend from "i18next-fs-backend";
import i18next from "i18next";
import { Service } from "typedi";
import { formatNumber } from "@statsify/util";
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

    // i18next passes its options third, which formatNumber would read as `trim`.
    i18next.services.formatter!.add("number", (value, lng) => formatNumber(value, lng));
  }
}
