/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { getGameCounts, getWatchdog } from "#hypixel";
import { authed } from "../orpc.ts";

export const hypixelResourcesRouter = authed.hypixelResources.router({
  watchdog: authed.hypixelResources.watchdog.handler(async () => {
    const watchdog = await getWatchdog();

    return {
      success: !!watchdog,
      watchdog,
    };
  }),

  gamecounts: authed.hypixelResources.gamecounts.handler(async () => {
    const gamecounts = await getGameCounts();

    return {
      success: !!gamecounts,
      gamecounts,
    };
  }),
});
