/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { TFunction, TOptions } from "i18next";

interface ILocalizeFunction {
  (key: string | string[]): string;
  (
    key: string | string[],
    options?: (TOptions & { returnDetails?: true; returnObjects?: true }) | string
  ): string;
  (key: string | string[], defaultValue?: string, options?: TOptions | string): string;
  (key: number): string;
}

export type LocalizeFunction = ILocalizeFunction & { locale: string };

export function createLocalizeFunction(
  fixedT: TFunction,
  locale: string,
): LocalizeFunction {
  const t = (...args: Parameters<LocalizeFunction>) => {
    if (typeof args[0] === "number")
      return fixedT("number", { value: args[0] });
    return fixedT(...(args as unknown as Parameters<TFunction>));
  };

  Object.defineProperty(t, "locale", { value: locale });

  return t as LocalizeFunction;
}
