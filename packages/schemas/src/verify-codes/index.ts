/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";

export class VerifyCode {
  @Field({ mongo: { unique: true } })
  uuid: string;

  @Field({ mongo: { unique: true } })
  code: string;

  @Field({ mongo: { expires: 300, default: Date.now } })
  expireAt: Date;

  constructor(uuid: string, code: string) {
    this.uuid = uuid;
    this.code = code;
  }
}
