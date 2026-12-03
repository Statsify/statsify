/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Bingo } from "./bingo.js";
import { Events } from "./events.js";
import { Fishing } from "./fishing.js";
import { type ExtractGameModes, GameModes } from "#game";
import { Field } from "#metadata";
import { getNetworkLevel } from "./util.js";
import type { APIData } from "@statsify/util";

export const GENERAL_MODES = new GameModes([{ api: "overall" }] as const);
export type GeneralModes = ExtractGameModes<typeof GENERAL_MODES>;

export class General {
  @Field()
  achievementPoints: number;

  @Field()
  giftsSent: number;

  @Field()
  karma: number;

  @Field({
    leaderboard: {
      fieldName: "Network Level",
      hidden: true,
      limit: Number.POSITIVE_INFINITY,
      formatter: getNetworkLevel,
      additionalFields: ["this.networkLevel"],
    },
    historical: {
      hidden: false,
      fieldName: "EXP Gained",
      formatter: Number,
    },
  })
  networkExp: number;

  @Field({
    leaderboard: { enabled: false },
    historical: { enabled: false, fieldName: "Levels Gained" },
    store: { default: 1 },
  })
  networkLevel: number;

  @Field({
    leaderboard: {
      additionalFields: ["this.highestRewardStreak"],
      limit: 50_000,
    },
  })
  currentRewardStreak: number;

  @Field({
    leaderboard: {
      additionalFields: ["this.currentRewardStreak"],
      limit: 50_000,
    },
  })
  highestRewardStreak: number;

  @Field({ leaderboard: { limit: 50_000 } })
  tournamentTributes: number;

  @Field()
  ranksGifted: number;

  @Field({
    leaderboard: {
      fieldName: "Tokens",
      name: "Classic Tokens",
      limit: 50_000,
    },
  })
  classicTokens: number;

  @Field()
  events: Events;

  @Field()
  bingo: Bingo;

  @Field()
  public fishing: Fishing;

  constructor(data: APIData, legacy: APIData) {
    this.achievementPoints = data.achievementPoints;

    this.karma = data.karma;
    this.networkExp = data.networkExp || 1;
    this.networkLevel = getNetworkLevel(this.networkExp);

    this.currentRewardStreak = data.rewardScore;
    this.highestRewardStreak = data.rewardHighScore;

    this.tournamentTributes = data.tourney?.total_tributes;

    this.giftsSent = data.giftingMeta?.bundlesGiven;
    this.ranksGifted = data.giftingMeta?.ranksGiven;

    this.classicTokens = legacy.total_tokens;

    this.events = new Events(data.seasonal);
    this.bingo = new Bingo(data.seasonal);
    this.fishing = new Fishing(data.stats?.MainLobby);
  }
}

export * from "./events.js";
export * from "./bingo.js";
export * from "./fishing.js";
