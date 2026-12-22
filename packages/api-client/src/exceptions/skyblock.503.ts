/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ORPCError } from "@orpc/client";

type SkyBlockUnavailableReason = "throttled" | "hypixel" | "market";

export class SkyBlockUnavailableException extends ORPCError<
  "SERVICE_UNAVAILABLE",
  { reason: SkyBlockUnavailableReason; retryAfter?: number }
> {
  constructor(reason: SkyBlockUnavailableReason, retryAfter?: number) {
    super("SERVICE_UNAVAILABLE", { message: "skyblock", data: { reason, retryAfter } });
  }
}
