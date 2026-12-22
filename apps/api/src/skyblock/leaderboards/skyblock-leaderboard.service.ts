/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type Constructor, type Flatten, flatten } from "@statsify/util";
import { type LeaderboardAdditionalStats, LeaderboardService } from "#leaderboards";
import {
  type LeaderboardSort,
  SkyBlockStats,
  type SkyBlockStatsRow,
  getLeaderboardField,
  serialize,
  skyblockStatsUuid,
} from "@statsify/schemas";
import { CacheLevel, type LeaderboardQuery, PlayerNotFoundException } from "@statsify/api-client";
import { formatProfileName } from "@statsify/skyblock";
import { getModelForClass } from "@typegoose/typegoose";
import type { PlayerService } from "#player";
import type { RedisClient } from "#redis";

const getBoardKey = (field: string) => `skyblockstats.${field}`;

const getRangeAhead = (sort: LeaderboardSort, score: number): [min: string, max: string] =>
  sort === "ASC" ? ["-inf", `(${score}`] : [`(${score}`, "+inf"];

export class SkyBlockLeaderboardService extends LeaderboardService {
  readonly #getPlayerService: () => PlayerService;
  readonly #statsModel = getModelForClass(SkyBlockStats);

  constructor(getPlayerService: () => PlayerService, redis: RedisClient) {
    super(redis);
    this.#getPlayerService = getPlayerService;
  }

  get #playerService() {
    return this.#getPlayerService();
  }

  async addMembers(
    uuid: string,
    currentProfileIds: string[],
    rows: SkyBlockStatsRow[],
    leftMemberIds: string[]
  ) {
    const deletedProfileRows = await this.#statsModel
      .find({ uuid, profileId: { $nin: currentProfileIds } })
      .select({ id: true })
      .lean()
      .exec();

    const removedIds = [...leftMemberIds, ...deletedProfileRows.map(({ id }) => id)];

    await Promise.all([...rows.map((row) => this.#saveRow(row)), this.#removeRows(removedIds)]);
  }

  async removePlayer(uuid: string) {
    const rows = await this.#statsModel.find({ uuid }).select({ id: true }).lean().exec();
    await this.#removeRows(rows.map(({ id }) => id));
  }

  async getLeaderboard<T>(
    constructor: Constructor<T>,
    field: string,
    input: number | string,
    type: LeaderboardQuery
  ) {
    const leaderboard = await super.getLeaderboard(constructor, field, input, type);

    if (leaderboard.data.length === 0) return leaderboard;

    const scores = await this.redis.zmScore(
      getBoardKey(field),
      leaderboard.data.map(({ id }) => id)
    );
    const ranks = await this.#getSharedRanks(field, scores.map(Number));

    return {
      ...leaderboard,
      data: leaderboard.data.map((row, index) => ({ ...row, position: ranks[index] })),
    };
  }

  protected async searchLeaderboardInput(input: string, field: string): Promise<number> {
    const player = await this.#playerService.get(input, CacheLevel.CACHE_ONLY, {
      uuid: true,
    });

    if (!player) throw new PlayerNotFoundException();

    const rows = await this.#statsModel
      .find({ uuid: player.uuid })
      .select({ id: true })
      .lean()
      .exec();
    const rankings = await Promise.all(
      rows.map(({ id }) => this.getLeaderboardRankings(SkyBlockStats, [field], id))
    );
    const ranks = rankings.flat().map(({ rank }) => rank);

    if (ranks.length === 0) throw new PlayerNotFoundException();

    return Math.min(...ranks);
  }

  protected async getAdditionalStats(
    ids: string[],
    fields: string[]
  ): Promise<Map<string, LeaderboardAdditionalStats>> {
    const selector: Record<string, boolean> = {
      id: true,
      uuid: true,
      cuteName: true,
      gameMode: true,
    };

    for (const field of fields) selector[field] = true;

    const [rows, players] = await Promise.all([
      this.#statsModel
        .find({ id: { $in: ids } })
        .select(selector)
        .lean()
        .exec(),
      this.#playerService.getKnownPlayers(ids.map(skyblockStatsUuid)),
    ]);

    const stats = new Map<string, LeaderboardAdditionalStats>();

    for (const row of rows) {
      const displayName = players.get(row.uuid)?.displayName;
      if (!displayName) continue;
      stats.set(row.id, {
        ...flatten(row),
        name: `${displayName}§r §7(${formatProfileName(row)}§7)`,
      });
    }

    return stats;
  }

  async #saveRow(row: SkyBlockStatsRow) {
    const stats = flatten(new SkyBlockStats(row));

    await Promise.all([
      this.#statsModel
        .replaceOne({ id: stats.id }, serialize(SkyBlockStats, stats), { upsert: true })
        .exec(),
      this.addLeaderboards(SkyBlockStats, stats, "id"),
    ]);
  }

  async #removeRows(ids: string[]) {
    if (ids.length === 0) return;

    await Promise.all([
      this.#statsModel.deleteMany({ id: { $in: ids } }).exec(),
      ...ids.map((id) =>
        this.addLeaderboards(SkyBlockStats, { id } as Flatten<SkyBlockStats>, "id", true)
      ),
    ]);
  }

  async #getSharedRanks(field: string, scores: number[]) {
    const { sort } = getLeaderboardField(SkyBlockStats, field);
    const pipeline = this.redis.multi();

    for (const score of scores) {
      pipeline.zCount(getBoardKey(field), ...getRangeAhead(sort, score));
    }

    const countsAhead = await pipeline.execAsPipeline();

    return countsAhead.map((count) => Number(count) + 1);
  }
}
