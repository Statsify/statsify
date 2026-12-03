/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import type { APIData } from "@statsify/util";

export class EasterSimulator {
  @Field()
  wins: number;

  @Field()
  eggsFound: number;

  constructor(data: APIData) {
    this.wins = data.wins_easter_simulator;
    this.eggsFound = data.eggs_found_easter_simulator;
  }
}

export class GrinchSimulator {
  @Field()
  wins: number;

  @Field()
  giftsFound: number;

  constructor(data: APIData) {
    this.wins = data.wins_grinch_simulator_v2;
    this.giftsFound = data.gifts_grinch_simulator_v2;
  }
}

export class HalloweenSimulator {
  @Field()
  wins: number;

  @Field()
  candyFound: number;

  constructor(data: APIData) {
    this.wins = data.wins_halloween_simulator;
    this.candyFound = data.candy_found_halloween_simulator;
  }
}

export class ScubaSimulator {
  @Field()
  wins: number;

  @Field()
  points: number;

  constructor(data: APIData) {
    this.wins = data.wins_scuba_simulator;
    this.points = data.total_points_scuba_simulator;
  }
}
