/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { CacheLevel, PlayerNotFoundException } from "@statsify/api-client";
import { type LeaderboardAdditionalStats, LeaderboardService } from "#leaderboards";
import { Player } from "@statsify/schemas";
import { flatten } from "@statsify/util";
import { getModelForClass } from "@typegoose/typegoose";
import type { PlayerService } from "#player";
import type { RedisClient } from "#redis";

export class PlayerLeaderboardService extends LeaderboardService {
  readonly #getPlayerService: () => PlayerService;
  readonly #playerModel = getModelForClass(Player);

  constructor(getPlayerService: () => PlayerService, redis: RedisClient) {
    super(redis);
    this.#getPlayerService = getPlayerService;
  }

  get #playerService() {
    return this.#getPlayerService();
  }

  async getRankings(fields: string[], uuid: string) {
    await this.#playerService.waitForSaves([uuid]);
    return this.getLeaderboardRankings(Player, fields, uuid);
  }

  protected async searchLeaderboardInput(input: string, field: string): Promise<number> {
    if (input.length <= 16) {
      const player = await this.#playerService.get(input, CacheLevel.CACHE_ONLY, {
        uuid: true,
      });

      if (!player) throw new PlayerNotFoundException();
      input = player.uuid;
    }

    const ranking = await this.getRankings([field], input);

    if (!ranking || !ranking[0] || !ranking[0].rank) throw new PlayerNotFoundException();

    return ranking[0].rank;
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

    selector.displayName = true;
    selector.uuid = true;

    await this.#playerService.waitForSaves(ids);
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
