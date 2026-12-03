/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type APIData, formatTime } from "@statsify/util";
import { Field } from "#metadata";
import { add, ratio, sub } from "@statsify/math";

export class SkyWarsMini implements SkyWarsMode {
  @Field()
  wins: number;

  @Field()
  losses: number;

  @Field()
  wlr: number;

  @Field()
  kills: number;

  @Field()
  deaths: number;

  @Field()
  kdr: number;

  @Field()
  gamesPlayed: number;

  @Field()
  assists: number;

  @Field({
    leaderboard: { formatter: formatTime, limit: 50_000 },
  })
  playtime: number;

  // Kit gets applied in the main class
  @Field({ store: { default: "default" } })
  kit: string;

  @Field({ store: { required: false } })
  public kitId?: string;

  constructor(data: APIData) {
    this.wins = data.wins_mini;
    this.kills = data.kills_mini;
    this.gamesPlayed = data.games_mini;
    this.assists = data.assists_mini;

    // Losses and Deaths aren't tracked for mini
    this.losses = sub(this.gamesPlayed, this.wins);
    this.deaths = this.losses;

    // Convert to milliseconds
    this.playtime = (data.time_played_mini ?? 0) * 1000;

    SkyWarsMode.applyRatios(this);
  }

  static applyRatios(data: SkyWarsMode) {
    data.kdr = ratio(data.kills, data.deaths);
    data.wlr = ratio(data.wins, data.losses);
  }
}

export class SkyWarsMode {
  @Field()
  wins: number;

  @Field()
  losses: number;

  @Field()
  wlr: number;

  @Field()
  kills: number;

  @Field()
  deaths: number;

  @Field()
  kdr: number;

  @Field()
  gamesPlayed: number;

  @Field()
  assists: number;

  @Field({
    leaderboard: { formatter: formatTime, limit: 50_000 },
  })
  playtime: number;

  // Kit gets applied in the main class
  @Field({ store: { default: "default" } })
  kit: string;

  // kit doesn't say whether it's a Normal or Insane kit, and both have a Scout
  @Field({ store: { required: false } })
  public kitId?: string;

  constructor(data: APIData, mode: string) {
    mode = mode ? `_${mode}` : mode;

    this.wins = data[`wins${mode}`];
    this.losses = data[`losses${mode}`];
    this.kills = data[`kills${mode}`];
    this.deaths = data[`deaths${mode}`];
    this.gamesPlayed = add(this.wins, this.losses);
    this.assists = data[`assists${mode}`];

    // Convert to milliseconds
    this.playtime = (data[`time_played${mode}`] ?? 0) * 1000;

    SkyWarsMode.applyRatios(this);
  }

  static applyRatios(data: SkyWarsMode) {
    data.kdr = ratio(data.kills, data.deaths);
    data.wlr = ratio(data.wins, data.losses);
  }
}

export class ChallengesSkyWars {
  @Field()
  totalWins: number;

  @Field()
  archerWins: number;

  @Field()
  halfHealthWins: number;

  @Field()
  noBlockWins: number;

  @Field()
  noChestWins: number;

  @Field()
  paperWins: number;

  @Field()
  rookieWins: number;

  @Field({ leaderboard: { fieldName: "UHC Wins" } })
  uhcWins: number;

  @Field()
  ultimateWarriorWins: number;

  constructor(data: APIData) {
    this.totalWins = data.challenge_wins;
    this.archerWins = data.challenge_wins_archer;
    this.halfHealthWins = data.challenge_wins_half_health;
    this.noBlockWins = data.challenge_wins_no_block;
    this.noChestWins = data.challenge_wins_no_chest;
    this.paperWins = data.challenge_wins_paper;
    this.rookieWins = data.challenge_wins_rookie;
    this.uhcWins = data.challenge_wins_uhc;
    this.ultimateWarriorWins = data.challenge_wins_ultimate_warrior;
  }
}
