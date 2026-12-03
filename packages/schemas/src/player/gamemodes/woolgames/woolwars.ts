/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import { ratio, sub } from "@statsify/math";
import type { APIData } from "@statsify/util";

export class WoolWarsClass {
  @Field()
  kills: number;

  @Field()
  deaths: number;

  @Field()
  kdr: number;

  @Field()
  assists: number;

  @Field({ leaderboard: { name: "Power-Ups" } })
  powerups: number;

  @Field({ leaderboard: { additionalFields: ["this.woolPlaced"] } })
  blocksBroken: number;

  @Field({ leaderboard: { additionalFields: ["this.blocksBroken"] } })
  woolPlaced: number;

  constructor(data: APIData = {}) {
    this.kills = data.kills;
    this.deaths = data.deaths;
    this.kdr = ratio(this.kills, this.deaths);
    this.assists = data.assists;

    this.powerups = data.powerups_gotten;
    this.blocksBroken = data.blocks_broken;
    this.woolPlaced = data.wool_placed;
  }
}

export class WoolWarsOverall extends WoolWarsClass {
  @Field()
  wins: number;

  @Field()
  gamesPlayed: number;

  @Field()
  losses: number;

  @Field()
  wlr: number;

  constructor(data: APIData = {}) {
    super(data);

    this.gamesPlayed = data.games_played;
    this.wins = data.wins;
    this.losses = sub(this.gamesPlayed, this.wins);
    this.wlr = ratio(this.wins, this.losses);
  }
}

export class WoolWars {
  @Field()
  overall: WoolWarsOverall;

  @Field()
  tank: WoolWarsClass;

  @Field()
  archer: WoolWarsClass;

  @Field()
  builder: WoolWarsClass;

  @Field()
  swordsman: WoolWarsClass;

  @Field()
  engineer: WoolWarsClass;

  @Field()
  golem: WoolWarsClass;

  @Field()
  assault: WoolWarsClass;

  @Field({ store: { default: "none" } })
  class: string;

  constructor(data: APIData = {}) {
    this.overall = new WoolWarsOverall(data.stats);
    this.tank = new WoolWarsClass(data.stats?.classes?.tank);
    this.archer = new WoolWarsClass(data.stats?.classes?.archer);
    this.builder = new WoolWarsClass(data.stats?.classes?.builder);
    this.swordsman = new WoolWarsClass(data.stats?.classes?.swordsman);
    this.engineer = new WoolWarsClass(data.stats?.classes?.engineer);
    this.golem = new WoolWarsClass(data.stats?.classes?.golem);
    this.assault = new WoolWarsClass(data.stats?.classes?.assault);
    this.class = data.selected_class;
  }
}
