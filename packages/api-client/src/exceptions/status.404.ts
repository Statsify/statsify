/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { NotFoundException } from "./base.404.js";
import { Player, PlayerStatus } from "@statsify/schemas";

export class StatusNotFoundException extends NotFoundException {
  uuid: string;
  displayName: string;
  prefixName: string;
  actions: PlayerStatus;

  constructor(player: Player) {
    super({
      message: "status",
      uuid: player.uuid,
      displayName: player.displayName,
      prefixName: player.prefixName,
      actions: player.status,
    });
  }
}
