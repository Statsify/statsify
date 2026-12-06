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

export class BedWarsChallenges implements GameChallenges {
  @Field(challengeFieldData)
  defensive: number;

  @Field(challengeFieldData)
  support: number;

  @Field(challengeFieldData)
  offensive: number;

  @Field({
    leaderboard: {
      fieldName: `${removeFormatting(FormattedGame.BEDWARS)} Total`,
      name: "Total",
    },
  })
  total: number;

  constructor(challenges: APIData) {
    this.defensive = challenges.BEDWARS__defensive;
    this.support = challenges.BEDWARS__support;
    this.offensive = challenges.BEDWARS__offensive;

    this.total = add(this.defensive, this.support, this.offensive);
  }
}
