/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import { ratio } from "@statsify/math";
import type { APIData } from "@statsify/util";

export class QuakeMode {
  @Field()
  wins: number;

  @Field()
  kills: number;

  @Field()
  deaths: number;

  @Field()
  kdr: number;

  @Field()
  headshots: number;

  @Field()
  killstreaks: number;

  @Field({ leaderboard: { enabled: false } })
  shotsFired: number;

  @Field()
  blocksTraveled: number;

  @Field({ leaderboard: { fieldName: "2017+ Kills", name: "2017+ Kills" } })
  postUpdateKills: number;

  @Field({ leaderboard: { enabled: false } })
  kwr: number;

  @Field({ leaderboard: { enabled: false } })
  quakeShotAccuracy: number;

  @Field({ leaderboard: { enabled: false } })
  headshotAccuracy: number;

  constructor(data: APIData, mode: string) {
    mode = mode ? `_${mode}` : mode;

    this.wins = data[`wins${mode}`];
    this.kills = data[`kills${mode}`];
    this.deaths = data[`deaths${mode}`];
    this.headshots = data[`headshots${mode}`];
    this.killstreaks = data[`killstreaks${mode}`];
    this.shotsFired = data[`shots_fired${mode}`];
    this.blocksTraveled = data[`distance_travelled${mode}`];
    this.postUpdateKills = data[`kills_since_update_feb_2017${mode}`];
    QuakeMode.applyRatios(this);
  }

  static applyRatios(data: QuakeMode) {
    data.kdr = ratio(data.kills, data.deaths);
    data.kwr = ratio(data.kills, data.wins);
    data.quakeShotAccuracy = ratio(data.postUpdateKills, data.shotsFired, 100);
    data.headshotAccuracy = ratio(data.headshots, data.postUpdateKills, 100);
  }
}
