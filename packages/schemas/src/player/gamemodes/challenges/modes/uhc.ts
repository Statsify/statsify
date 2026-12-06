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

export class UHCChallenges implements GameChallenges {
  @Field(challengeFieldData)
  longshot: number;

  @Field(challengeFieldData)
  perfectStart: number;

  @Field(challengeFieldData)
  hunter: number;

  @Field(challengeFieldData)
  threat: number;

  @Field({
    leaderboard: {
      fieldName: `${removeFormatting(FormattedGame.UHC)} Total`,
      name: "Total",
    },
  })
  total: number;

  constructor(challenges: APIData) {
    this.longshot = challenges.UHC__longshot_challenge;
    this.perfectStart = challenges.UHC__perfect_start_challenge;
    this.hunter = challenges.UHC__hunter_challenge;
    this.threat = challenges.UHC__threat_challenge;

    this.total = add(this.longshot, this.perfectStart, this.hunter, this.threat);
  }
}
