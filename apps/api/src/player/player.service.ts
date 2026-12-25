/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type APIData, type Flatten, flatten } from "@statsify/util";
import { CacheLevel, PlayerNotFoundException, StatusNotFoundException } from "@statsify/api-client";
import type { HypixelService } from "#hypixel";
import { Player, deserialize, serialize } from "@statsify/schemas";
import type { PlayerLeaderboardService } from "./leaderboards/player-leaderboard.service.ts";
import type { PlayerSearchService, RedisPlayer } from "./search/player-search.service.ts";
import { getModelForClass } from "@typegoose/typegoose";
import { rootLogger } from "../logger.ts";
import { setImmediate } from "node:timers/promises";

const logger = rootLogger.child({ context: "PlayerService" });

export class PlayerService {
  readonly #hypixelService: HypixelService;
  readonly #playerLeaderboardService: PlayerLeaderboardService;
  readonly #playerSearchService: PlayerSearchService;
  readonly #playerModel = getModelForClass(Player);
  readonly #pendingSaves = new Map<string, Promise<void>>();

  constructor(
    hypixelService: HypixelService,
    playerLeaderboardService: PlayerLeaderboardService,
    playerSearchService: PlayerSearchService
  ) {
    this.#hypixelService = hypixelService;
    this.#playerLeaderboardService = playerLeaderboardService;
    this.#playerSearchService = playerSearchService;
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
    }

    const mongoPlayer = await this.#findMongoDocument(tag, selector);

    if (mongoPlayer && this.#hypixelService.shouldCache(mongoPlayer.expiresAt, cacheLevel)) {
      return deserialize(Player, mongoPlayer);
    }

    const player = await this.#hypixelService.getPlayer(mongoPlayer?.uuid ?? tag);

    if (player) {
      player.expiresAt = Date.now() + 120_000;
      player.sessionReset = mongoPlayer?.sessionReset;
      player.guildId = mongoPlayer?.guildId;

      const flatPlayer = flatten(player);
      flatPlayer.isNew = !mongoPlayer;
      this.#queueSave(flatPlayer, mongoPlayer?.username);

      return deserialize(Player, flatPlayer);
    } else if (mongoPlayer) {
      return deserialize(Player, mongoPlayer);
    }

    return null;
  }

  async update(data: APIData) {
    const player = new Player(data);

    const mongoPlayer = await this.#findMongoDocument(player.uuid, {
      username: true,
      guildId: true,
    });

    player.guildId = mongoPlayer?.guildId;
    player.expiresAt = Date.now() + 120_000;

    const flatPlayer = flatten(player);
    await this.#saveOne(flatPlayer, { previousUsername: mongoPlayer?.username });
    return flatPlayer;
  }

  waitForSaves(uuids: string[]) {
    return Promise.all(uuids.map((uuid) => this.#pendingSaves.get(uuid)));
  }

  getPlayers(start: number, end: number) {
    return this.#playerLeaderboardService["getLeaderboardFromRedis"](
      Player,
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

    if (!player) throw new PlayerNotFoundException();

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
      this.#playerLeaderboardService.addLeaderboards(Player, player, "uuid", true),
    ]);

    return true;
  }

  #queueSave(player: Flatten<Player>, previousUsername?: string) {
    const keys = [player.uuid, player.usernameToLower];
    if (previousUsername && previousUsername !== player.username)
      keys.push(previousUsername.toLowerCase());

    const previous = this.#pendingSaves.get(player.uuid);
    const save = Promise.all([previous, setImmediate()])
      .then(() => this.#saveOne(player, { previousUsername, registerAutocomplete: true }))
      .catch((error) => logger.error(error))
      .finally(() => {
        for (const key of keys) {
          if (this.#pendingSaves.get(key) === save) this.#pendingSaves.delete(key);
        }
      });

    for (const key of keys) this.#pendingSaves.set(key, save);
  }

  async #saveOne(
    flatPlayer: Flatten<Player>,
    {
      previousUsername,
      registerAutocomplete,
    }: { previousUsername?: string; registerAutocomplete?: boolean }
  ) {
    if (previousUsername && previousUsername !== flatPlayer.username)
      await this.#playerSearchService.delete(previousUsername);

    const serializedPlayer = serialize<Player>(Player, flatPlayer);

    const promises = [
      this.#playerModel
        .replaceOne({ uuid: flatPlayer.uuid }, serializedPlayer, { upsert: true })
        .exec(),
      this.#playerLeaderboardService.addLeaderboards(Player, flatPlayer, "uuid", false),
    ];

    if (registerAutocomplete)
      promises.push(this.#playerSearchService.add(flatPlayer as RedisPlayer));

    const results = await Promise.allSettled(promises);
    const errors = results
      .filter((result) => result.status === "rejected")
      .map((result) => result.reason);
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, "Player save failed");
  }

  async #findMongoDocument(
    tag: string,
    selector: Record<string, boolean> = {}
  ): Promise<Flatten<Player> | null> {
    const type = tag.length > 16 ? "uuid" : "usernameToLower";
    const key = tag.replaceAll("-", "").toLowerCase();
    await this.#pendingSaves.get(key);

    const mongoPlayer: Player | null = await this.#playerModel
      .findOne()
      .where(type)
      .equals(key)
      .select(selector)
      .lean()
      .exec();

    if (!mongoPlayer) return null;

    mongoPlayer.cached = true;

    return flatten(mongoPlayer);
  }
}
