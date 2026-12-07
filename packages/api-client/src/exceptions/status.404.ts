/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ORPCError } from "@orpc/client";
import type { Player, PlayerStatus } from "@statsify/schemas";

export class StatusNotFoundException extends ORPCError<
  "NOT_FOUND",
  { uuid: string; displayName: string; prefixName: string; actions: PlayerStatus }
> {
  constructor(player: Player) {
    super("NOT_FOUND", {
      message: "status",
      data: {
        uuid: player.uuid,
        displayName: player.displayName,
        prefixName: player.prefixName,
        actions: player.status,
      },
    });
  }
}
