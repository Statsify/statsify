/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import type { APIData } from "@statsify/util";

export class GuildMember {
  @Field()
  rank: string;

  @Field()
  uuid: string;

  @Field()
  displayName?: string;

  @Field()
  username?: string;

  @Field({ leaderboard: { enabled: false } })
  joinTime: number;

  @Field({ leaderboard: { enabled: false } })
  questParticipation: number;

  @Field({ type: () => [Number], leaderboard: { enabled: false } })
  expHistory: number[];

  @Field({ type: () => [String] })
  expHistoryDays: string[];

  @Field({ leaderboard: { enabled: false } })
  daily: number;

  @Field({ leaderboard: { enabled: false } })
  weekly: number;

  @Field({ leaderboard: { enabled: false } })
  monthly: number;

  @Field({ leaderboard: { enabled: false } })
  expiresAt: number;

  @Field()
  guildId?: string;

  constructor(data: APIData) {
    this.rank = data.rank;
    this.uuid = data.uuid;
    this.joinTime = data.joined;
    this.questParticipation = data.questParticipation ?? 0;

    this.expHistory = [];
    this.expHistoryDays = [];

    this.daily = 0;
    this.weekly = 0;
    this.monthly = 0;

    for (const [index, [day, exp]] of Object.entries(
      data.expHistory as Record<string, number>
    ).entries()) {
      this.expHistory[index] = exp;
      this.expHistoryDays[index] = day;
      if (index === 0) this.daily = exp;
      this.weekly += exp;
    }
  }

  static isGuildMaster(member: GuildMember): boolean {
    return !!/^guild\s*master$/i.test(member.rank);
  }
}
