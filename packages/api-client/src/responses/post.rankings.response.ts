/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export class PostLeaderboardRankingsResponse {
  field: string;
  name: string;
  value: number | string;
  rank: number;
}

export class PostSkyBlockRankingsResponse extends PostLeaderboardRankingsResponse {
  id: string;
}
