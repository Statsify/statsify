/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ORPCError } from "@orpc/client";

export class SkyBlockNotFoundException extends ORPCError<"NOT_FOUND", { itemName?: string }> {
  constructor(
    message: "skyblock" | "not_fetched" | "profile" | "item" | "price" | "head",
    itemName?: string
  ) {
    super("NOT_FOUND", { message, data: { itemName } });
  }
}
