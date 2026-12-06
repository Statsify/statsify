/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { PostLeaderboardResponse } from "@statsify/api-client";

// Not PostLeaderboardResponse: leaderboard metadata types `fieldName` as optional
export type LeaderboardResponse = Omit<PostLeaderboardResponse, "fields"> & {
  fields: (string | undefined)[];
};
