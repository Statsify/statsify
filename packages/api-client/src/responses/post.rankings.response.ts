/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { GameMode } from "@statsify/skyblock";

export class PostLeaderboardRankingsResponse {
  field: string;
  name: string;
  value: number | string;
  rank: number;
}

class SkyBlockRanking extends PostLeaderboardRankingsResponse {
  profileId: string;
}

export class PostSkyBlockRankingsResponse {
  uuid: string;
  displayName: string;
  profiles: { profileId: string; cuteName: string; gameMode: GameMode }[];
  rankings: SkyBlockRanking[];
}
