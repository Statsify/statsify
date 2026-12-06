/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "#api-data";
import { removeFormatting } from "@statsify/format";
import { Field } from "#metadata";
import { FormattedGame } from "#game";
import { add } from "@statsify/math";
import { challengeFieldData } from "../util.js";
import type { GameChallenges } from "../game-challenges.js";

export class WallsChallenges implements GameChallenges {
  @Field(challengeFieldData)
  firstBlood: number;

  @Field(challengeFieldData)
  powerhouse: number;

  @Field(challengeFieldData)
  looting: number;

  @Field(challengeFieldData)
  doubleKill: number;

  @Field({
    leaderboard: {
      fieldName: `${removeFormatting(FormattedGame.WALLS)} Total`,
      name: "Total",
    },
  })
  total: number;

  constructor(challenges: APIData) {
    this.firstBlood = challenges.WALLS__first_blood_challenge;
    this.powerhouse = challenges.WALLS__powerhouse_challenge;
    this.looting = challenges.WALLS__looting_challenge;
    this.doubleKill = challenges.WALLS__double_kill_challenge;

    this.total = add(this.firstBlood, this.powerhouse, this.looting, this.doubleKill);
  }
}
