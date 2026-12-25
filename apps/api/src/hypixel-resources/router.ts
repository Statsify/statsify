/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { HypixelUnavailableError } from "@statsify/contract";
import { fetchGameCounts, fetchWatchdog } from "../hypixel.ts";
import { authed } from "../orpc.ts";
import { getOrThrow } from "../result.ts";

export const hypixelResourcesRouter = authed.hypixelResources.router({
  watchdog: authed.hypixelResources.watchdog.handler(async () => {
    const watchdog = await fetchWatchdog().mapErr(
      (error) => new HypixelUnavailableError({ cause: error })
    );

    return getOrThrow(watchdog);
  }),

  gamecounts: authed.hypixelResources.gamecounts.handler(async () => {
    const gamecounts = await fetchGameCounts().mapErr(
      (error) => new HypixelUnavailableError({ cause: error })
    );

    return getOrThrow(gamecounts);
  }),
});
