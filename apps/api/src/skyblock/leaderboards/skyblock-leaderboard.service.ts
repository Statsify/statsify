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
  Player,
  SkyBlockStats,
  type SkyBlockStatsRow,
  getLeaderboardField,
  getLeaderboardFields,
  serialize,
  skyblockStatsId,
  skyblockStatsUuid,
} from "@statsify/schemas";
import { type LeaderboardQuery, PlayerNotFoundException } from "@statsify/api-client";
import { formatProfileName } from "@statsify/skyblock/display";
import { getModelForClass } from "@typegoose/typegoose";
import type { PlayerService } from "#player";
import type { RedisClient } from "#redis";

const formatMemberName = (
  displayName: string,
  row: Pick<SkyBlockStatsRow, "cuteName" | "gameMode">
) => `${displayName}§r §7(${formatProfileName(row)}§7)`;

const getBoardKey = (field: string) => `skyblockstats.${field}`;

const toRemovedRow = (id: string) => ({ id }) as Flatten<SkyBlockStats>;

const BOARDS = getLeaderboardFields(SkyBlockStats).map(([field]) => ({
  field,
  mode: field.split(".")[0],
  ...getLeaderboardField(SkyBlockStats, field),
}));

type Board = (typeof BOARDS)[number];

// A hidden board ranks a sort key and shows its first additional field.
const getShownPath = ({ hidden, additionalFields }: Board) =>
  hidden ? additionalFields?.[0] : undefined;

const SHOWN_PATHS = Object.fromEntries(
  BOARDS.map(getShownPath)
    .filter((path) => path !== undefined)
    .map((path) => [path, true])
);

export class SkyBlockLeaderboardService extends LeaderboardService {
  readonly #getPlayerService: () => PlayerService;
  readonly #statsModel = getModelForClass(SkyBlockStats);
  readonly #playerModel = getModelForClass(Player);

  constructor(getPlayerService: () => PlayerService, redis: RedisClient) {
    super(redis);
    this.#getPlayerService = getPlayerService;
  }

  get #playerService() {
    return this.#getPlayerService();
  }

  async getKnownPlayers(uuids: string[]): Promise<Map<string, string | undefined>> {
    const players = await this.#playerModel
      .find({ uuid: { $in: uuids } })
      .select({ uuid: true, rank: true })
      .lean()
      .exec();
    return new Map(players.map(({ uuid, rank }) => [uuid, rank]));
  }

  async addMembers(
    uuid: string,
    currentProfileIds: string[],
    rows: SkyBlockStatsRow[],
    removed: string[]
  ) {
    const [stored, gone] = await Promise.all([
      this.#statsModel
        .find({
          id: {
            $in: rows.map((row) => skyblockStatsId(row.uuid, row.profileId)),
          },
        })
        .select({ id: true, overall: true, networthAsOf: true })
        .lean()
        .exec(),
      this.#statsModel
        .find({ uuid, profileId: { $nin: currentProfileIds } })
        .select({ id: true })
        .lean()
        .exec(),
    ]);

    const storedById = new Map(stored.map((row) => [row.id, row]));

    const members = rows.map((row) => {
      const old = storedById.get(skyblockStatsId(row.uuid, row.profileId));
      return flatten(
        new SkyBlockStats({
          ...row,
          networthAsOf: row.networthAsOf ?? old?.networthAsOf,
          boards: { ...old?.overall, ...row.boards },
        })
      );
    });

    const dropped = [...removed, ...gone.map(({ id }) => id)];

    const writes: Promise<unknown>[] = [
      ...members.map((member) =>
        this.#statsModel
          .replaceOne({ id: member.id }, serialize(SkyBlockStats, member), {
            upsert: true,
          })
          .exec()
      ),
      ...members.map((member) => this.addLeaderboards(SkyBlockStats, member, "id")),
      ...dropped.map((id) => this.addLeaderboards(SkyBlockStats, toRemovedRow(id), "id", true)),
    ];

    if (dropped.length > 0) {
      writes.push(this.#statsModel.deleteMany({ id: { $in: dropped } }).exec());
    }

    await Promise.all(writes);
  }

  async removePlayer(uuid: string) {
    const rows = await this.#statsModel.find({ uuid }).select({ id: true }).lean().exec();

    await Promise.all([
      this.#statsModel.deleteMany({ uuid }).exec(),
      ...rows.map(({ id }) => this.addLeaderboards(SkyBlockStats, toRemovedRow(id), "id", true)),
    ]);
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

  // Each board counts once, at the player's best profile on it.
  async getPlayerRankings(tag: string) {
    const player = await this.#playerService.findMongoDocument(tag, {
      uuid: true,
    });
    if (!player) throw new PlayerNotFoundException();

    const rows = await this.#statsModel
      .find({ uuid: player.uuid })
      .select({ id: true, gameMode: true, ...SHOWN_PATHS })
      .lean()
      .exec();
    const flatRows = new Map(
      rows.map((row) => [row.id, flatten(row) as LeaderboardAdditionalStats])
    );

    const boards = BOARDS.map((board) => ({
      board,
      ids: rows
        .filter((row) => board.mode === "overall" || row.gameMode === board.mode)
        .map(({ id }) => id),
    })).filter(({ ids }) => ids.length > 0);

    const scores = this.redis.multi();
    for (const { board, ids } of boards) {
      scores.zmScore(getBoardKey(board.field), ids);
    }
    const scored = (await scores.execAsPipeline()) as unknown as (number | null)[][];

    const best: (Board & { id: string; score: number })[] = [];
    for (const [index, { board, ids }] of boards.entries()) {
      const ascending = board.sort === "ASC";
      let pick: { id: string; score: number } | undefined;

      for (const [row, reply] of scored[index].entries()) {
        if (reply === null) continue;
        const score = Number(reply);
        const ahead = !pick || (ascending ? score < pick.score : score > pick.score);
        if (ahead) pick = { id: ids[row], score };
      }

      if (pick) best.push({ ...board, ...pick });
    }

    const places = this.redis.multi();
    for (const { field, sort, score, id } of best) {
      const key = getBoardKey(field);
      if (sort === "ASC") places.zCount(key, "-inf", `(${score}`).zRank(key, id);
      else places.zCount(key, `(${score}`, "+inf").zRevRank(key, id);
    }
    const replies = await places.execAsPipeline();

    // Ties share a rank, but only the first `limit` positions are on a board.
    return best
      .map((board, index) => ({
        ...board,
        rank: Number(replies[2 * index]) + 1,
        position: Number(replies[2 * index + 1]),
      }))
      .filter(({ position, limit }) => position < limit)
      .toSorted((a, b) => a.rank - b.rank)
      .map((board) => {
        const { field, name, id, rank } = board;
        const path = getShownPath(board);
        const metadata = path ? getLeaderboardField(SkyBlockStats, path, false) : board;
        const value = path ? (flatRows.get(id)?.[path] ?? metadata.default) : board.score;
        return {
          field,
          name,
          id,
          rank,
          value: metadata.formatter ? metadata.formatter(value) : value,
        };
      });
  }

  protected async searchLeaderboardInput(input: string, field: string): Promise<number> {
    const player = await this.#playerService.findMongoDocument(input, {
      uuid: true,
    });
    if (!player) throw new PlayerNotFoundException();

    const rank = await this.#getBestRank(player.uuid, field);
    const { limit } = getLeaderboardField(SkyBlockStats, field);
    if (rank === undefined || rank >= limit) {
      throw new PlayerNotFoundException();
    }

    return rank + 1;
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
      this.#playerModel
        .find({ uuid: { $in: ids.map(skyblockStatsUuid) } })
        .select({ uuid: true, displayName: true })
        .lean()
        .exec(),
    ]);

    const namesByUuid = new Map(players.map((player) => [player.uuid, player.displayName]));
    const stats = new Map<string, LeaderboardAdditionalStats>();

    for (const row of rows) {
      const displayName = namesByUuid.get(row.uuid);
      if (!displayName) continue;
      stats.set(row.id, { ...flatten(row), name: formatMemberName(displayName, row) });
    }

    return stats;
  }

  async #getSharedRanks(field: string, scores: number[]) {
    const key = getBoardKey(field);
    const ascending = getLeaderboardField(SkyBlockStats, field).sort === "ASC";
    const distinct = [...new Set(scores)];

    const pipeline = this.redis.multi();
    for (const score of distinct) {
      if (ascending) pipeline.zCount(key, "-inf", `(${score}`);
      else pipeline.zCount(key, `(${score}`, "+inf");
    }

    const ahead = await pipeline.execAsPipeline();
    return scores.map((score) => Number(ahead[distinct.indexOf(score)]) + 1);
  }

  async #getBestRank(uuid: string, field: string) {
    const rows = await this.#statsModel.find({ uuid }).select({ id: true }).lean().exec();
    const key = getBoardKey(field);
    const ascending = getLeaderboardField(SkyBlockStats, field).sort === "ASC";

    const pipeline = this.redis.multi();
    for (const { id } of rows) {
      if (ascending) pipeline.zRank(key, id);
      else pipeline.zRevRank(key, id);
    }

    const ranks = (await pipeline.execAsPipeline()).filter((rank) => rank !== null).map(Number);
    return ranks.length > 0 ? Math.min(...ranks) : undefined;
  }
}
