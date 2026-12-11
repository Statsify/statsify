/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed } from "../orpc.ts";

export const hypixelResourcesRouter = authed.hypixelResources.router({
  watchdog: authed.hypixelResources.watchdog.handler(async ({ context }) => {
    const watchdog = await context.hypixelService.getWatchdog();

    return {
      success: !!watchdog,
      watchdog,
    };
  }),

  gamecounts: authed.hypixelResources.gamecounts.handler(async ({ context }) => {
    const gamecounts = await context.hypixelService.getGameCounts();

    return {
      success: !!gamecounts,
      gamecounts,
    };
  }),
});
