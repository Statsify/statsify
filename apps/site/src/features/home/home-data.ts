/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { reportRouteError } from "~/lib/sentry";
import { rpc } from "~/lib/orpc";
import type { HomePreviews } from "@statsify/contract";

export type HomeData = HomePreviews & {
  // Skip edge caching when the upstream request fails.
  unavailable?: true;
};

const NO_PREVIEWS: HomeData = {
  players: { bedwars: null, skywars: null, duels: null, arcade: null, session: null },
  guild: null,
  leaderboard: null,
  unavailable: true,
};

export const getHomeData = (): Promise<HomeData> =>
  rpc.home.previews().catch((error: unknown) => {
    reportRouteError(error);
    return NO_PREVIEWS;
  });
