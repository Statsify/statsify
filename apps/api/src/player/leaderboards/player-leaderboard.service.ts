/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { CacheLevel, PlayerNotFoundException } from "@statsify/api-client";
import { type LeaderboardAdditionalStats, LeaderboardService } from "#leaderboards";
import { Player } from "@statsify/schemas";
import { flatten, isUuid, normalizeUuid } from "@statsify/util";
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

  protected async searchLeaderboardInput(input: string, field: string): Promise<number> {
    const uuid = isUuid(input)
      ? normalizeUuid(input)
      : (await this.#playerService.get(input, CacheLevel.CACHE_ONLY, { uuid: true }))?.uuid;

    if (!uuid) throw new PlayerNotFoundException();

    const ranking = await this.getLeaderboardRankings(Player, [field], uuid);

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
    selector.username = true;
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
