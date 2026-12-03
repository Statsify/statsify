/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { GUILD_ID_REGEX, GuildNotFoundException } from "@statsify/api-client";
import { Guild } from "@statsify/schemas";
import { InjectModel } from "@m8a/nestjs-typegoose";
import { InjectRedis } from "#redis";
import { Injectable } from "@nestjs/common";
import { LeaderboardAdditionalStats, LeaderboardService } from "#leaderboards";
import { Redis } from "ioredis";
import { flatten } from "@statsify/util";
import type { ReturnModelType } from "@typegoose/typegoose";

@Injectable()
export class GuildLeaderboardService extends LeaderboardService {
  readonly #guildModel: ReturnModelType<typeof Guild>;

  constructor(
    @InjectModel(Guild) guildModel: ReturnModelType<typeof Guild>,
    @InjectRedis() redis: Redis
  ) {
    super(redis);
    this.#guildModel = guildModel;
  }

  protected async searchLeaderboardInput(input: string, field: string): Promise<number> {
    let id = input;

    if (!GUILD_ID_REGEX.test(input)) {
      const guild = await this.#guildModel
        .findOne()
        .where("nameToLower")
        .equals(input.toLowerCase())
        .select({ id: true })
        .lean()
        .exec();

      if (!guild) throw new GuildNotFoundException();
      id = guild.id;
    }

    const ranking = await this.getLeaderboardRankings(Guild, [field], id);

    const rank = ranking?.[0]?.rank;
    if (!rank) throw new GuildNotFoundException();

    return rank;
  }

  protected async getAdditionalStats(
    ids: string[],
    fields: string[]
  ): Promise<Map<string, LeaderboardAdditionalStats>> {
    const selector = fields.reduce(
      (acc, key) => {
        acc[key] = true;
        return acc;
      },
      {} as Record<string, boolean>
    );

    selector.id = true;
    selector.nameFormatted = true;

    const guilds = await this.#guildModel
      .find({ id: { $in: ids } })
      .select(selector)
      .lean()
      .exec();

    return new Map(
      guilds.map((guild) => {
        const additionalStats = flatten(guild) as LeaderboardAdditionalStats;
        additionalStats.name = additionalStats.nameFormatted;

        return [guild.id, additionalStats];
      })
    );
  }
}
