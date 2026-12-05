/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ServiceUnavailableException } from "@nestjs/common";

type SkyBlockUnavailableReason = "throttled" | "hypixel" | "market";

export class SkyBlockUnavailableException extends ServiceUnavailableException {
  statusCode: number;
  message: string;
  error: string;
  reason: SkyBlockUnavailableReason;
  retryAfter?: number;

  constructor(reason: SkyBlockUnavailableReason, retryAfter?: number) {
    super({
      statusCode: 503,
      error: "Service Unavailable",
      message: "skyblock",
      reason,
      retryAfter,
    });
  }
}
