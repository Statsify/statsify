/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { os } from "../orpc.js";

export const hypixelResourcesRouter = os.hypixelResources.router({
  watchdog: os.hypixelResources.watchdog.handler(async ({ context }) => {
    const watchdog = await context.hypixelService.getWatchdog();

    return {
      success: !!watchdog,
      watchdog,
    };
  }),

  gamecounts: os.hypixelResources.gamecounts.handler(async ({ context }) => {
    const gamecounts = await context.hypixelService.getGameCounts();

    return {
      success: !!gamecounts,
      gamecounts,
    };
  }),
});
