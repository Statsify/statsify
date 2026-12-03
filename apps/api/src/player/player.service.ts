/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { InjectModel, type MongoModel } from "#mongo";
import {
  type APIData,
  type Circular,
  type Flatten,
  flatten,
} from "@statsify/util";
import { CacheLevel, StatusNotFoundException } from "@statsify/api-client";
import { HypixelService } from "#hypixel";
import {
  Inject,
  Injectable,
  NotFoundException,
  forwardRef,
} from "@nestjs/common";
import {
  type Player,
  PlayerSchema,
  compute,
  deserialize,
  player as parsePlayer,
  serialize,
  withDependencies,
} from "@statsify/schemas";
import { PlayerLeaderboardService } from "./leaderboards/player-leaderboard.service.js";
import {
  PlayerSearchService,
  RedisPlayer,
} from "./search/player-search.service.js";

type PlayerModel = MongoModel<typeof PlayerSchema>;

@Injectable()
export class PlayerService {
  readonly #hypixelService: HypixelService;
  readonly #playerLeaderboardService: Circular<PlayerLeaderboardService>;
  readonly #playerSearchService: PlayerSearchService;
  readonly #playerModel: PlayerModel;

  constructor(
    hypixelService: HypixelService,
    @Inject(forwardRef(() => PlayerLeaderboardService))
    playerLeaderboardService: Circular<PlayerLeaderboardService>,
    playerSearchService: PlayerSearchService,
    @InjectModel(PlayerSchema) playerModel: PlayerModel
  ) {
    this.#hypixelService = hypixelService;
    this.#playerLeaderboardService = playerLeaderboardService;
    this.#playerSearchService = playerSearchService;
    this.#playerModel = playerModel;
  }

  /**
   *
   * @param tag UUID or username
   * @param cacheLevel What type of data to return (cached/live)
   * @param selector (optional) A mongo selector to select specific fields
   */
  async get(
    tag: string,
    cacheLevel: CacheLevel,
    selector?: Record<string, boolean>
  ): Promise<Player | null> {
    // ensure we have all the necessary data to replace the player document if we don't do a cache only request
    if (selector && Object.keys(selector).length > 0) {
      selector.uuid = true;
      selector.username = true;
      selector.guildId = true;
      selector.sessionReset = true;
      selector.expiresAt = true;

      // Reading builds computed fields again, like displayName from rank, so it needs their inputs
      selector = Object.fromEntries(
        withDependencies(PlayerSchema, Object.keys(selector)).map((path) => [path, true])
      );
    }

    const mongoPlayer = await this.#findMongoDocument(tag, selector);

    if (
      mongoPlayer &&
      this.#hypixelService.shouldCache(mongoPlayer.expiresAt, cacheLevel)
    ) {
      return deserialize(PlayerSchema, mongoPlayer);
    }

    const player = await this.#hypixelService.getPlayer(
      mongoPlayer?.uuid ?? tag
    );

    if (player) {
      player.expiresAt = Date.now() + 120_000;
      player.sessionReset = mongoPlayer?.sessionReset;
      player.guildId = mongoPlayer?.guildId;

      if (mongoPlayer && mongoPlayer.username !== player.username)
        await this.#playerSearchService.delete(mongoPlayer.username);

      const flatPlayer = await this.saveOne(player, true);

      flatPlayer.isNew = !mongoPlayer;

      return deserialize(PlayerSchema, flatPlayer);
    } else if (mongoPlayer) {
      return deserialize(PlayerSchema, mongoPlayer);
    }

    return null;
  }

  async update(data: APIData) {
    const player = compute(PlayerSchema, parsePlayer(data));

    const mongoPlayer = await this.#findMongoDocument(player.uuid, {
      username: true,
      guildId: true,
    });

    if (mongoPlayer && mongoPlayer.username !== player.username)
      await this.#playerSearchService.delete(mongoPlayer.username);

    player.guildId = mongoPlayer?.guildId;
    player.expiresAt = Date.now() + 120_000;

    return this.saveOne(player, false);
  }

  getPlayers(start: number, end: number) {
    return this.#playerLeaderboardService["getLeaderboardFromRedis"](
      PlayerSchema,
      "stats.general.networkExp",
      start,
      end
    );
  }

  async getStatus(tag: string) {
    const player = await this.get(tag, CacheLevel.CACHE, {
      uuid: true,
      displayName: true,
      prefixName: true,
      status: true,
    });

    if (!player) throw new NotFoundException("player");

    const [status, games] = await Promise.all([
      this.#hypixelService.getStatus(player.uuid),
      this.#hypixelService.getRecentGames(player.uuid),
    ]);

    if (!status) throw new StatusNotFoundException(player);

    status.displayName = player.displayName;
    status.prefixName = player.prefixName;
    status.uuid = player.uuid;
    status.actions = player.status;
    status.recentGames = games;

    return status;
  }

  /**
   *
   * @param tag UUID or Username of the player
   * @description Deletes a player from mongo and redis
   */
  async delete(tag: string) {
    const player = await this.#findMongoDocument(tag, {});

    if (!player) return false;

    await Promise.all([
      this.#playerModel.deleteOne({ uuid: player.uuid }).exec(),
      this.#playerSearchService.delete(player.username),
      this.#playerLeaderboardService.addLeaderboards(
        PlayerSchema,
        player,
        "uuid",
        true
      ),
    ]);

    return true;
  }

  async saveOne(player: Player, registerAutocomplete: boolean) {
    // Serialize and flatten the player
    const flatPlayer = flatten(player);
    const serializedPlayer = serialize(PlayerSchema, flatPlayer);

    const promises = [
      this.#playerModel
        .replaceOne({ uuid: player.uuid }, serializedPlayer, { upsert: true })
        .exec(),
      this.#playerLeaderboardService.addLeaderboards(
        PlayerSchema,
        flatPlayer,
        "uuid",
        false
      ),
    ];

    if (registerAutocomplete)
      promises.push(this.#playerSearchService.add(flatPlayer as RedisPlayer));

    await Promise.all(promises);
    return flatPlayer;
  }

  async #findMongoDocument(
    tag: string,
    selector: Record<string, boolean> = {}
  ): Promise<Flatten<Player> | null> {
    const type = tag.length > 16 ? "uuid" : "usernameToLower";

    const mongoPlayer: Player | null = await this.#playerModel
      .findOne()
      .where(type)
      .equals(tag.replaceAll("-", "").toLowerCase())
      .select(selector)
      .lean()
      .exec();

    if (!mongoPlayer) return null;

    mongoPlayer.cached = true;

    return flatten(mongoPlayer);
  }
}
