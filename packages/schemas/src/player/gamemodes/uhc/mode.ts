/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import { ratio } from "@statsify/math";
import type { APIData } from "@statsify/util";

export class UHCMode {
  @Field()
  wins: number;

  @Field()
  kills: number;

  @Field()
  deaths: number;

  @Field()
  kdr: number;

  @Field()
  headsEaten: number;

  @Field()
  ultimatesCrafted: number;

  @Field()
  extraUltimates: number;

  constructor(data: APIData, mode: string) {
    mode = mode ? `_${mode}` : mode;

    this.wins = data[`wins${mode}`];
    this.kills = data[`kills${mode}`];
    this.deaths = data[`deaths${mode}`];
    this.headsEaten = data[`heads_eaten${mode}`];
    this.extraUltimates = data[`extra_ultimates_crafted${mode}`];
    this.ultimatesCrafted = data[`ultimates_crafted${mode}`];

    UHCMode.applyRatios(this);
  }

  static applyRatios(data: UHCMode) {
    data.kdr = ratio(data.kills, data.deaths);
  }
}
