/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ApiProperty } from "@nestjs/swagger";
import { NotFoundException } from "./base.404.js";

export class SessionNotFoundException extends NotFoundException {
  @ApiProperty()
  uuid: string;

  @ApiProperty()
  displayName: string;

  constructor(uuid: string, displayName: string) {
    super({
      message: "session",
      uuid,
      displayName,
    });
  }
}
