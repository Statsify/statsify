/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ApiProperty } from "@nestjs/swagger";

export class PostLeaderboardRankingsResponse {
  @ApiProperty({ description: "The name of the requested ranking" })
  field: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  value: number | string;

  @ApiProperty()
  rank: number;
}

export class PostSkyBlockRankingsResponse extends PostLeaderboardRankingsResponse {
  @ApiProperty({
    description: "The ranked row: the player's uuid and the profile's id, joined by a colon",
  })
  public id: string;
}
