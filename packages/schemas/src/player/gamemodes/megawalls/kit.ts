/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type APIData, formatTime } from "@statsify/util";
import { Field } from "#metadata";
import { add, ratio } from "@statsify/math";

const limit = 1_000;

export class MegaWallsKit {
  @Field({ leaderboard: { limit } })
  wins: number;

  @Field({ leaderboard: { limit } })
  losses: number;

  @Field({ leaderboard: { limit } })
  wlr: number;

  @Field({ leaderboard: { limit } })
  kills: number;

  @Field({ leaderboard: { limit } })
  deaths: number;

  @Field({ leaderboard: { limit } })
  kdr: number;

  @Field({ leaderboard: { limit } })
  finalKills: number;

  @Field({ leaderboard: { enabled: false } })
  finalAssists: number;

  @Field({ leaderboard: { limit } })
  finalDeaths: number;

  @Field({ leaderboard: { limit } })
  fkdr: number;

  @Field({ leaderboard: { enabled: false } })
  assists: number;

  @Field({
    leaderboard: { limit: 10_000, formatter: formatTime },
  })
  playtime: number;

  @Field({ leaderboard: { enabled: false } })
  witherDamage: number;

  @Field({ leaderboard: { enabled: false } })
  witherKills: number;

  @Field({ leaderboard: { limit } })
  points: number;

  @Field({
    leaderboard: { enabled: false },
    historical: { enabled: false },
    store: { default: 1 },
  })
  public kitLevel: number;

  constructor(data: APIData, kit: string) {
    this.kitLevel = data.classes?.[kit]?.skill_level_d;
    kit = kit ? `${kit}_` : kit;

    this.wins = data[`${kit}wins`];
    this.losses = data[`${kit}losses`];
    this.wlr = ratio(this.wins, this.losses);

    this.kills = data[`${kit}kills`];
    this.assists = data[`${kit}assists`];
    this.deaths = data[`${kit}deaths`];

    this.finalKills = data[`${kit}final_kills`];
    this.finalAssists = data[`${kit}final_assists`];
    this.finalDeaths = data[`${kit}final_deaths`];

    this.playtime = (data[`${kit}time_played`] ?? 0) * 60_000;
    this.witherDamage = data[`${kit}wither_damage`];
    this.witherKills = data[`${kit}wither_kills`];

    this.points = data[`${kit}class_points`];

    MegaWallsKit.applyRatios(this);
  }

  static applyRatios(kit: MegaWallsKit) {
    kit.kdr = ratio(kit.kills, kit.deaths);
    kit.fkdr = ratio(kit.finalKills, kit.finalDeaths);
  }
}

export class MegaWallsOverall extends MegaWallsKit {
  @Field()
  declare wins: number;

  @Field()
  declare losses: number;

  @Field()
  declare wlr: number;

  @Field()
  declare kills: number;

  @Field()
  declare deaths: number;

  @Field()
  declare kdr: number;

  @Field()
  declare finalKills: number;

  @Field()
  declare finalAssists: number;

  @Field()
  declare finalDeaths: number;

  @Field()
  declare fkdr: number;

  @Field()
  declare assists: number;

  @Field({ leaderboard: { formatter: formatTime } })
  declare playtime: number;

  constructor(data: APIData) {
    super(data, "");

    this.finalDeaths = add(data.final_deaths, data.finalDeaths);
    this.witherDamage = add(data.wither_damage, data.witherDamage);

    MegaWallsOverall.applyRatios(this);
  }
}
