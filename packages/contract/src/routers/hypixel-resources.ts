/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import type { GameCounts, Watchdog } from "@statsify/schemas";
import { authed, AuthRole } from "../auth.ts";
import { HypixelUnavailableError } from "../errors.ts";

export const hypixelResources = {
  watchdog: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/hypixel-resources/watchdog" }))
    .output(type<Watchdog>())
    .errors({
      [HypixelUnavailableError.code]: HypixelUnavailableError,
    }),

  gamecounts: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/hypixel-resources/gamecounts" }))
    .output(type<GameCounts>())
    .errors({
      [HypixelUnavailableError.code]: HypixelUnavailableError,
    }),
};
