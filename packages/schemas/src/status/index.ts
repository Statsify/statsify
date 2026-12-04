/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import { Game } from "#game";
import { PlayerStatus } from "#player";
import { RecentGame } from "./recent-game.js";
import type { APIData } from "@statsify/util";

export class Status {
  @Field()
  uuid: string;

  @Field()
  displayName: string;

  @Field()
  prefixName: string;

  @Field()
  actions: PlayerStatus;

  @Field()
  online: boolean;

  @Field()
  game: Game;

  @Field({ store: { required: false } })
  mode?: string;

  @Field({ store: { required: false } })
  map?: string;

  @Field()
  recentGames: RecentGame[];

  constructor(data: APIData) {
    this.online = data.online;
    this.game = new Game(data.gameType ?? "LIMBO");
    this.mode = data.mode;
    this.map = data.map;
    this.recentGames = [];
  }
}

export * from "./recent-game.js";
