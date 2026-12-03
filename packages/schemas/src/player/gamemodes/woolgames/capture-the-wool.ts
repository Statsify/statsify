/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type APIData, formatTime, parseTime } from "@statsify/util";
import { Field } from "#metadata";
import { ratio } from "@statsify/math";

export class CaptureTheWool {
  @Field()
  wins: number;

  @Field()
  losses: number;

  @Field()
  wlr: number;

  @Field()
  draws: number;

  @Field()
  kills: number;

  @Field()
  deaths: number;

  @Field()
  kdr: number;

  @Field()
  assists: number;

  @Field()
  woolCaptured: number;

  @Field()
  woolPickedUp: number;

  @Field({
    leaderboard: {
      sort: "ASC",
      formatter: formatTime,
      parser: parseTime,
      additionalFields: ["this.wins"],
      limit: 50_000,
    },
  })
  fastestWin: number;

  @Field({
    leaderboard: {
      sort: "ASC",
      formatter: formatTime,
      parser: parseTime,
      additionalFields: ["this.woolCaptured"],
      limit: 50_000,
    },
  })
  fastestWoolCapture: number;

  @Field({
    leaderboard: { formatter: formatTime, parser: parseTime, limit: 50_000 },
  })
  longestGame: number;

  @Field({ leaderboard: { additionalFields: ["this.goldSpent"] } })
  goldEarned: number;

  @Field({ leaderboard: { additionalFields: ["this.goldEarned"] } })
  goldSpent: number;

  @Field({ leaderboard: { additionalFields: ["this.deathsToWoolHolder"] } })
  killsOnWoolHolder: number;

  @Field({ leaderboard: { additionalFields: ["this.killsOnWoolHolder"] } })
  deathsToWoolHolder: number;

  @Field({ leaderboard: { additionalFields: ["this.deathsAsWoolHolder"] } })
  killsAsWoolHolder: number;

  @Field({ leaderboard: { additionalFields: ["this.killsAsWoolHolder"] } })
  deathsAsWoolHolder: number;

  constructor(data: APIData = {}) {
    this.wins = data.participated_wins;
    this.losses = data.participated_losses;
    this.wlr = ratio(this.wins, this.losses);
    this.draws = data.participated_draws;

    this.kills = data.kills;
    this.deaths = data.deaths;
    this.kdr = ratio(this.kills, this.deaths);
    this.assists = data.assists;

    this.woolCaptured = data.wools_captured;
    this.woolPickedUp = data.wools_stolen;

    this.longestGame = (data.longest_game ?? 0) * 1000;
    this.fastestWin = (data.fastest_win ?? 0) * 1000;
    this.fastestWoolCapture = (data.fastest_wool_capture ?? 0) * 1000;

    this.goldEarned = data.gold_earned;
    this.goldSpent = Math.abs(data.gold_spent ?? 0);

    this.killsOnWoolHolder = data.kills_on_woolholder;
    this.deathsToWoolHolder = data.deaths_to_woolholder;

    this.killsAsWoolHolder = data.kills_with_wool;
    this.deathsAsWoolHolder = data.deaths_with_wool;
  }
}
