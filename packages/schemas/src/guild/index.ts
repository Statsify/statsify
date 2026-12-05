/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Color } from "#color";
import { ExpByGame } from "./exp-by-game.js";
import { Field } from "#metadata";
import { GameCode, GameIdMapping } from "#game";
import { GuildAchievements } from "./achievements.js";
import { GuildMember } from "./member.js";
import { GuildRank } from "./rank.js";
import { Progression } from "#progression";
import { createLevelParser } from "../util/parse-leaderboard-value.js";
import { getLevel } from "./util.js";
import type { APIData } from "@statsify/util";

const limit = 100_000;

export class Guild {
  @Field({ mongo: { index: true, unique: true }, store: { required: true } })
  id: string;

  @Field()
  name: string;

  @Field({ mongo: { index: true, lowercase: true }, store: { required: true } })
  nameToLower: string;

  @Field()
  nameFormatted: string;

  @Field({ store: { required: false } })
  description?: string;

  @Field({ leaderboard: { enabled: false } })
  createdAt: number;

  @Field({
    leaderboard: {
      fieldName: "Level",
      hidden: true,
      additionalFields: ["level"],
      limit,
      parser: createLevelParser((exp: number) => getLevel(exp).level),
    },
  })
  exp: number;

  @Field({ leaderboard: { enabled: false } })
  level: number;

  @Field()
  progression: Progression;

  @Field({ type: () => [GuildMember] })
  members: GuildMember[];

  @Field({ type: () => [GuildRank] })
  ranks: GuildRank[];

  @Field({ leaderboard: { fieldName: "Achievements -" } })
  achievements: GuildAchievements;

  @Field({ type: () => [String] })
  preferredGames: GameCode[];

  @Field({ store: { default: true } })
  publiclyListed: boolean;

  @Field()
  tag: string;

  @Field()
  tagColor: Color;

  @Field()
  tagFormatted: string;

  @Field({ leaderboard: { fieldName: "GEXP -" } })
  expByGame: ExpByGame;

  @Field({ type: () => [Number], leaderboard: { enabled: false } })
  expHistory: number[];

  @Field({ type: () => [String] })
  expHistoryDays: string[];

  @Field({ type: () => [Number], leaderboard: { enabled: false } })
  scaledExpHistory: number[];

  @Field({
    leaderboard: { limit, name: "Daily GEXP", fieldName: "GEXP", resetEvery: "day" },
  })
  daily: number;

  @Field({ leaderboard: { limit, name: "Weekly GEXP", fieldName: "GEXP" } })
  weekly: number;

  @Field({ leaderboard: { limit, name: "Monthly GEXP", fieldName: "GEXP" } })
  monthly: number;

  @Field({
    leaderboard: { limit, name: "Scaled Daily GEXP", fieldName: "GEXP", resetEvery: "day" },
  })
  scaledDaily: number;

  @Field({ leaderboard: { limit, name: "Scaled Weekly GEXP", fieldName: "GEXP" } })
  scaledWeekly: number;

  @Field({ leaderboard: { limit, name: "Scaled Monthly GEXP", fieldName: "GEXP" } })
  scaledMonthly: number;

  @Field({ leaderboard: { limit } })
  questParticipation: number;

  @Field({ leaderboard: { enabled: false } })
  expiresAt: number;

  @Field({ store: { store: false } })
  cached?: boolean;

  constructor(data: APIData = {}) {
    // oxlint-disable-next-line no-underscore-dangle
    this.id = data._id; // Hypixel uses MongoDB which has object id fields that start with an underscore
    this.name = data.name;
    this.nameToLower = this.name?.toLowerCase();
    this.description = data.description;

    this.createdAt = data.created;

    this.tag = data.tag;
    this.tagColor = new Color(data.tagColor ?? "GRAY");
    this.tagFormatted = this.tag ? `${this.tagColor}[${this.tag}${this.tagColor}]` : "";

    this.nameFormatted = `${this.tagColor}${this.name}${
      this.tagFormatted ? ` ${this.tagFormatted}` : ""
    }`;

    this.exp = data.exp;

    const { level, current, max } = getLevel(this.exp);

    this.level = level;
    this.progression = new Progression(current, max);
    this.expByGame = new ExpByGame(data.guildExpByGameType ?? {});

    this.achievements = new GuildAchievements(this.level, data.achievements ?? {});

    this.preferredGames = (data.preferredGames ?? [])
      .map((g: GameCode) => GameIdMapping[g])
      .filter(Boolean);

    this.publiclyListed = data.publiclyListed;

    this.daily = 0;
    this.weekly = 0;
    this.monthly = 0;

    this.scaledDaily = 0;
    this.scaledWeekly = 0;
    this.scaledMonthly = 0;

    this.questParticipation = 0;

    this.expHistory = [];
    this.expHistoryDays = [];
    this.scaledExpHistory = [];
    this.members = [];

    if (data.members) {
      for (const member of data.members) {
        this.members.push(new GuildMember(member));
      }
    }

    this.ranks = [
      new GuildRank({
        name: "Guild Master",
        tag: data.hideGmTag ? null : "GM",
        priority: Number.MAX_SAFE_INTEGER,
        defualt: false,
      }),
    ];

    if (data.ranks) {
      for (const rank of data.ranks) {
        this.ranks.push(new GuildRank(rank));
      }
    }

    this.ranks = this.ranks.sort((a, b) => b.priority - a.priority);
  }
}

export * from "./achievements.js";
export * from "./member.js";
export * from "./rank.js";
export * from "./exp-by-game.js";
