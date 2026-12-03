/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ApiProperty } from "@nestjs/swagger";

export class LeaderboardItem {
  @ApiProperty()
  id: string;

  @ApiProperty({
    type: [Number],
    description: "The leaderboard fields returned",
    isArray: true,
  })
  fields: number[];

  @ApiProperty({
    description:
      "The player's formatted name, it also includes prefixes like bedwars star or duels title",
  })
  name: string;

  @ApiProperty()
  position: number;

  @ApiProperty({
    required: false,
    description: "Whether the player was the searched for player",
  })
  highlight?: boolean;
}

export class PostLeaderboardResponse {
  @ApiProperty({
    type: [String],
    description: "The name of the requested leaderboard fields",
  })
  fields: string[];

  @ApiProperty({ type: [LeaderboardItem] })
  data: LeaderboardItem[];

  @ApiProperty()
  page: number;

  @ApiProperty()
  name: string;
}
