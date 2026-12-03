/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ApiProperty } from "@nestjs/swagger";
import { ServiceUnavailableException } from "@nestjs/common";

export class HypixelUnavailableException extends ServiceUnavailableException {
  @ApiProperty()
  statusCode: number;

  @ApiProperty()
  message: string;

  @ApiProperty()
  error: string;

  @ApiProperty({
    required: false,
    description: "Seconds until Hypixel stops rate limiting Statsify, only set when it is",
  })
  retryAfter?: number;

  constructor(retryAfter?: number) {
    super({
      statusCode: 503,
      error: "Service Unavailable",
      message: "hypixel",
      retryAfter,
    });
  }
}
