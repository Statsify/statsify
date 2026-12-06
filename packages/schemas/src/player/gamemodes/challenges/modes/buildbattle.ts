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

export class BuildBattleChallenges implements GameChallenges {
  @Field(challengeFieldData)
  topThree: number;

  @Field(challengeFieldData)
  guesser: number;

  @Field({
    leaderboard: {
      fieldName: `${removeFormatting(FormattedGame.BUILD_BATTLE)} Total`,
      name: "Total",
    },
  })
  total: number;

  constructor(challenges: APIData) {
    this.topThree = challenges.BUILD_BATTLE__top_3_challenge;
    this.guesser = challenges.BUILD_BATTLE__guesser_challenge;

    this.total = add(this.topThree, this.guesser);
  }
}
