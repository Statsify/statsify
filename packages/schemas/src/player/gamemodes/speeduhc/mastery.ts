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

export class SpeedUHCMastery {
  @Field()
  wins: number;

  @Field()
  losses: number;

  @Field()
  wlr: number;

  @Field()
  kills: number;

  @Field()
  deaths: number;

  @Field()
  kdr: number;

  constructor(data: APIData, mastery: string) {
    const suffix = `_mastery_${mastery}`;

    this.wins = data[`wins${suffix}`];
    this.losses = data[`losses${suffix}`];
    this.kills = data[`kills${suffix}`];
    this.deaths = data[`deaths${suffix}`];

    this.wlr = ratio(this.wins, this.losses);
    this.kdr = ratio(this.kills, this.deaths);
  }
}
