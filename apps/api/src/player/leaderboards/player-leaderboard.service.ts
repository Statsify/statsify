/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { CacheLevel, PlayerNotFoundException } from "@statsify/api-client";
import { type Circular, flatten } from "@statsify/util";
import { Inject, Injectable, forwardRef } from "@nestjs/common";
import { InjectModel } from "@m8a/nestjs-typegoose";
import { InjectRedis } from "#redis";
import { LeaderboardAdditionalStats, LeaderboardService } from "#leaderboards";
import { Player } from "@statsify/schemas";
import { PlayerService } from "#player";
import { Redis } from "ioredis";
import type { ReturnModelType } from "@typegoose/typegoose";

@Injectable()
export class PlayerLeaderboardService extends LeaderboardService {
  readonly #playerService: Circular<PlayerService>;
  readonly #playerModel: ReturnModelType<typeof Player>;

  constructor(
    @Inject(forwardRef(() => PlayerService))
    playerService: Circular<PlayerService>,
    @InjectModel(Player) playerModel: ReturnModelType<typeof Player>,
    @InjectRedis() redis: Redis
  ) {
    super(redis);
    this.#playerService = playerService;
    this.#playerModel = playerModel;
  }

  protected async searchLeaderboardInput(input: string, field: string): Promise<number> {
    if (input.length <= 16) {
      // Not CACHE_ONLY: a stored name whose owner renamed is only noticed on a refresh
      const player = await this.#playerService.get(input, CacheLevel.CACHE, {
        uuid: true,
      });

      if (!player) throw new PlayerNotFoundException();
      input = player.uuid;
    }

    const ranking = await this.getLeaderboardRankings(Player, [field], input);

    if (!ranking || !ranking[0] || !ranking[0].rank) throw new PlayerNotFoundException();

    return ranking[0].rank;
  }

  protected async getAdditionalStats(
    ids: string[],
    fields: string[]
  ): Promise<Map<string, LeaderboardAdditionalStats>> {
    const selector = fields.reduce((acc, key) => {
      acc[key] = true;
      return acc;
    }, {} as Record<string, boolean>);

    selector.displayName = true;
    selector.uuid = true;

    const players = await this.#playerModel
      .find({ uuid: { $in: ids } })
      .select(selector)
      .lean()
      .exec();

    return new Map(
      players.map((player) => {
        const additionalStats = flatten(player) as LeaderboardAdditionalStats;
        additionalStats.name = additionalStats.displayName;

        return [player.uuid, additionalStats];
      })
    );
  }
}
