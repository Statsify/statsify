/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { RequestOutcome } from "@statsify/logger";

export interface AnalyticsEvents {
  "bot started": {
    server_count?: number;
    user_install_count?: number;
  };
  "command finished": {
    command: string;
    outcome: RequestOutcome;
    duration_ms: number;
    locale: string;
    discord_locale?: string;
    message_reason?: string;
    tier?: string;
    tip?: string;
    verified?: boolean;
  };
  "account verified": {
    locale: string;
  };
}
