/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ApiProperty } from "@nestjs/swagger";

export class Key {
  @ApiProperty()
  name: string;

  @ApiProperty()
  lifetimeRequests: number;

  @ApiProperty()
  recentRequests: number;

  @ApiProperty()
  resetTime: number;

  @ApiProperty()
  limit: number;
}
