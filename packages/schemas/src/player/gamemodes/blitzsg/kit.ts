/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "#api-data";
import { findScoreIndex } from "#find-score";
import { formatTime } from "@statsify/format";
import { Field } from "#metadata";
import { add, ratio, sub } from "@statsify/math";

const limit = 1_000;

export class BlitzSGKit {
  @Field({ leaderboard: { limit } })
  gamesPlayed: number;

  @Field({ leaderboard: { enabled: false }, store: { default: 1 } })
  level: number;

  @Field({ leaderboard: { limit, fieldName: "EXP" } })
  exp: number;

  @Field({ leaderboard: { enabled: false } })
  prestige: number;

  @Field({ leaderboard: { limit } })
  kills: number;

  @Field({ leaderboard: { limit } })
  deaths: number;

  @Field({ leaderboard: { limit } })
  kdr: number;

  @Field({ leaderboard: { limit } })
  wins: number;

  @Field({ leaderboard: { enabled: false } })
  losses: number;

  @Field({ leaderboard: { limit } })
  wlr: number;

  @Field({
    store: { required: false },
    leaderboard: { formatter: formatTime, limit: 50_000 },
  })
  playtime: number;

  constructor(data: APIData, kit: string) {
    this.gamesPlayed = data[`games_played_${kit}`];

    this.exp = data[`exp_${kit}`];
    this.prestige = data[`p${kit}`];

    this.wins = add(data[`wins_${kit}`], data[`wins_teams_${kit}`]);
    this.deaths = sub(this.gamesPlayed, this.wins);

    this.losses = this.deaths;
    this.wlr = ratio(this.wins, this.losses);

    this.kills = data[`kills_${kit}`];
    this.kdr = ratio(this.kills, this.deaths);

    this.playtime = (data[`time_played_${kit}`] ?? 0) * 1000;

    const defaultKits = [
      "archer",
      "meatmaster",
      "speleologist",
      "baker",
      "knight",
      "guardian",
      "scout",
      "hunter",
      "hype train",
      "fisherman",
      "armorer",
    ];

    const specialKits = ["donkeytamer", "warrior", "ranger", "phoenix", "milkman"];

    if (kit in data) {
      this.level = data[kit] + 1;
    } else if (defaultKits.includes(kit) && this.exp > 0) {
      this.level = 1;
    } else if (specialKits.includes(kit)) {
      const prestiges = [1, 100, 250, 500, 1000, 1500, 2000, 2500, 5000, 10_000];

      this.level =
        findScoreIndex(
          prestiges.map((n) => ({ req: n })),
          this.exp
        ) + 1;
    }

    this.level = this.level ?? 1;
  }
}
