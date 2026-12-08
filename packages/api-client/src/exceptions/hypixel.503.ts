/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ORPCError } from "@orpc/client";

export class HypixelUnavailableException extends ORPCError<
  "SERVICE_UNAVAILABLE",
  { retryAfter?: number }
> {
  constructor(retryAfter?: number) {
    super("SERVICE_UNAVAILABLE", { message: "hypixel", data: { retryAfter } });
  }
}
