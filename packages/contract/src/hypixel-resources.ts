/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { oc, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import type { GameCounts, Watchdog } from "@statsify/schemas";

export const hypixelResources = {
  watchdog: oc
    .meta(openapi({ method: "GET", path: "/hypixelresources/watchdog" }))
    .output(type<{ success: boolean; watchdog: Watchdog | null }>()),

  gamecounts: oc
    .meta(openapi({ method: "GET", path: "/hypixelresources/gamecounts" }))
    .output(type<{ success: boolean; gamecounts: GameCounts | null }>()),
};
