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

  @Field({ leaderboard: { fieldName: "2017+ Kills", name: "2017+ Kills" } })
  postUpdateKills: number;

  @Field({ leaderboard: { enabled: false } })
  kwr: number;

  @Field({ leaderboard: { enabled: false } })
  quakeShotAccuracy: number;

  constructor(data: APIData, mode: string) {
    const suffix = mode ? `_${mode}` : mode;

    this.wins = data[`wins${suffix}`];
    this.kills = data[`kills${suffix}`];
    this.deaths = data[`deaths${suffix}`];
    this.headshots = data[`headshots${suffix}`];
    this.killstreaks = data[`killstreaks${suffix}`];
    this.shotsFired = data[`shots_fired${suffix}`];
    this.postUpdateKills = data[`kills_since_update_feb_2017${suffix}`];
    QuakeMode.applyRatios(this);
  }

  static applyRatios(data: QuakeMode) {
    data.kdr = ratio(data.kills, data.deaths);
    data.kwr = ratio(data.kills, data.wins);
    data.quakeShotAccuracy = ratio(data.postUpdateKills, data.shotsFired, 100);
  }
}
