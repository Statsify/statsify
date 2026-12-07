/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ORPCError } from "@orpc/client";

export class SessionNotFoundException extends ORPCError<
  "NOT_FOUND",
  { uuid: string; displayName: string }
> {
  constructor(uuid: string, displayName: string) {
    super("NOT_FOUND", { message: "session", data: { uuid, displayName } });
  }
}
