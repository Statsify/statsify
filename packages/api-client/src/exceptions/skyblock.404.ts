/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { NotFoundException } from "./base.404.js";

export class SkyBlockNotFoundException extends NotFoundException {
  itemName?: string;

  // not_fetched: a CACHE_ONLY lookup found no stored copy to read.
  constructor(
    message: "skyblock" | "not_fetched" | "profile" | "item" | "price" | "head",
    itemName?: string
  ) {
    super({ message, itemName });
  }
}
