/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import type { APIData } from "@statsify/util";

export class BuildBattleGuessTheBuild {
  @Field()
  wins: number;

  constructor(data: APIData) {
    this.wins = data.wins_guess_the_build;
  }
}

export class BuildBattleMultiplayerMode {
  @Field()
  wins: number;

  constructor(data: APIData, mode: string) {
    this.wins = data[`wins_${mode}_normal`];
  }
}

export class BuildBattleOverall {
  @Field()
  wins: number;

  constructor(data: APIData) {
    this.wins = data.wins;
  }
}

export class BuildBattlePro {
  @Field()
  wins: number;

  constructor(data: APIData) {
    this.wins = data.wins_solo_pro;
  }
}

export class BuildBattleSpeedBuilders {
  @Field()
  wins: number;

  @Field()
  perfectBuilds: number;

  constructor(data: APIData, achievements: APIData) {
    this.wins = data.wins_speed_builders;
    this.perfectBuilds = achievements.buildbattle_speed_builders_perfectionist;
  }
}
