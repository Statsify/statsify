/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export class LeaderboardItem {
  id: string;
  fields: number[];
  name: string;
  position: number;
  highlight?: boolean;
}

export class PostLeaderboardResponse {
  fields: string[];
  data: LeaderboardItem[];
  page: number;
  name: string;
}
