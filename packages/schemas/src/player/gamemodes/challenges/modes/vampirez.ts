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

export class VampireZChallenges implements GameChallenges {
  @Field(challengeFieldData)
  fang: number;

  @Field(challengeFieldData)
  gold: number;

  @Field(challengeFieldData)
  purifying: number;

  @Field(challengeFieldData)
  lastStand: number;

  @Field({
    leaderboard: {
      fieldName: `${removeFormatting(FormattedGame.VAMPIREZ)} Total`,
      name: "Total",
    },
  })
  total: number;

  constructor(challenges: APIData) {
    this.fang = challenges.VAMPIREZ__fang_challenge;
    this.gold = challenges.VAMPIREZ__gold_challenge;
    this.purifying = challenges.VAMPIREZ__purifying_challenge;
    this.lastStand = challenges.VAMPIREZ__last_stand_challenge;

    this.total = add(this.fang, this.gold, this.purifying, this.lastStand);
  }
}
