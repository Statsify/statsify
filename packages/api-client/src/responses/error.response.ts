/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ApiProperty } from "@nestjs/swagger";

export class ErrorResponse {
  @ApiProperty()
  statusCode: number;

  @ApiProperty({ type: [String] })
  message: string[];

  @ApiProperty()
  error: string;
}
