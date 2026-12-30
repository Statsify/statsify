/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type APIData, type Flatten, flatten } from "@statsify/util";
import {
  CacheLevel,
  HypixelUnavailableException,
  MojangUnavailableException,
  PlayerNotFoundException,
  StatusNotFoundException,
} from "@statsify/api-client";
import { type HypixelService, keepAliveAgent } from "#hypixel";
import { Player, deserialize, serialize } from "@statsify/schemas";
import type { PlayerLeaderboardService } from "./leaderboards/player-leaderboard.service.ts";
import type { PlayerSearchService, RedisPlayer } from "./search/player-search.service.ts";
import { fetch } from "undici";
import { getModelForClass } from "@typegoose/typegoose";
import { rootLogger } from "../logger.ts";

const logger = rootLogger.child({ context: "PlayerService" });

export const MOJANG_REQUEST_TIMEOUT = 5_000;
export const PLAYER_CACHE_DURATION = 120_000;

interface PlayerLookup {
  player: Player | null;
  hypixelError?: HypixelUnavailableException;
}

const throwMojangUnavailable = (error: unknown): never => {
  logger.error(error);
  throw new MojangUnavailableException();
};

export class PlayerService {
  readonly #hypixelService: HypixelService;
  readonly #playerLeaderboardService: PlayerLeaderboardService;
  readonly #playerSearchService: PlayerSearchService;
  readonly #playerModel = getModelForClass(Player);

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
    const { player } = await this.getWithFallback(tag, cacheLevel, selector);
    return player;
  }

  async getWithFallback(
    tag: string,
    cacheLevel: CacheLevel,
    selector?: Record<string, boolean>
  ): Promise<PlayerLookup> {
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
      return { player: deserialize(Player, mongoPlayer) };
    }

    const isUsername = tag.length <= 16;

    if (isUsername && !mongoPlayer) {
      const uuid = await this.#resolveUuid(tag, null);
      return uuid ? this.getWithFallback(uuid, cacheLevel, selector) : { player: null };
    }

    const storedUuid = mongoPlayer?.uuid ?? tag;

    const [uuid, { player, hypixelError }] = await Promise.all([
      isUsername ? this.#resolveUuid(tag, storedUuid) : storedUuid,
      this.#hypixelService
        .getPlayer(storedUuid)
        .then((player): PlayerLookup => ({ player }))
        .catch((error): PlayerLookup => {
          if (!mongoPlayer || !(error instanceof HypixelUnavailableException)) throw error;
          return { player: null, hypixelError: error };
        }),
    ]);

    if (uuid !== storedUuid) return this.getWithFallback(uuid, cacheLevel, selector);

    if (player) {
      player.expiresAt = Date.now() + PLAYER_CACHE_DURATION;
      player.sessionReset = mongoPlayer?.sessionReset;
      player.guildId = mongoPlayer?.guildId;

      if (mongoPlayer && mongoPlayer.username !== player.username)
        await this.#playerSearchService.delete(mongoPlayer.username);

      const flatPlayer = await this.saveOne(player, true);

      flatPlayer.isNew = !mongoPlayer;

      return { player: deserialize(Player, flatPlayer) };
    } else if (mongoPlayer) {
      return { player: deserialize(Player, mongoPlayer), hypixelError };
    }

    return { player: null };
  }

  async update(data: APIData) {
    const player = new Player(data);

    const mongoPlayer = await this.#findMongoDocument(player.uuid, {
      username: true,
      guildId: true,
    });

    if (mongoPlayer && mongoPlayer.username !== player.username)
      await this.#playerSearchService.delete(mongoPlayer.username);

    player.guildId = mongoPlayer?.guildId;
    player.expiresAt = Date.now() + PLAYER_CACHE_DURATION;

    return this.saveOne(player, false);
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
    const uuid = await this.#findUuid(tag);
    if (!uuid) throw new PlayerNotFoundException();

    const [player, status, games] = await Promise.all([
      this.get(uuid, CacheLevel.CACHE, {
        uuid: true,
        displayName: true,
        prefixName: true,
        status: true,
      }),
      this.#hypixelService.getStatus(uuid),
      this.#hypixelService.getRecentGames(uuid).catch((error) => {
        if (error instanceof HypixelUnavailableException) return [];
        throw error;
      }),
    ]);

    if (!player) throw new PlayerNotFoundException();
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

  async saveOne(player: Player, registerAutocomplete: boolean) {
    // Serialize and flatten the player
    const flatPlayer = flatten(player);
    const serializedPlayer = serialize<Player>(Player, flatPlayer);

    const promises = [
      this.#playerModel
        .replaceOne({ uuid: player.uuid }, serializedPlayer, { upsert: true })
        .exec(),
      this.#playerLeaderboardService.addLeaderboards(Player, flatPlayer, "uuid", false),
    ];

    if (registerAutocomplete)
      promises.push(this.#playerSearchService.add(flatPlayer as RedisPlayer));

    await Promise.all(promises);
    return flatPlayer;
  }

  async getUuid(username: string): Promise<string> {
    const url = `https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(username)}`;

    const response = await fetch(url, {
      dispatcher: keepAliveAgent,
      signal: AbortSignal.timeout(MOJANG_REQUEST_TIMEOUT),
    }).catch(throwMojangUnavailable);

    if (response.status === 400 || response.status === 404) throw new PlayerNotFoundException();

    if (!response.ok) {
      const message = `Fetching ${url} failed with status code ${response.status}`;

      if (response.status === 429) logger.warn(message);
      else logger.error(message);

      throw new MojangUnavailableException();
    }

    const data = (await response.json().catch(throwMojangUnavailable)) as AccountProfile;
    return data.id;
  }

  async #resolveUuid<T extends string | null>(name: string, storedUuid: T): Promise<string | T> {
    try {
      return await this.getUuid(name);
    } catch (error) {
      if (error instanceof PlayerNotFoundException) return storedUuid;
      if (storedUuid && error instanceof MojangUnavailableException) return storedUuid;
      throw error;
    }
  }

  async #findUuid(tag: string) {
    if (tag.length > 16) return tag;

    const mongoPlayer = await this.#findMongoDocument(tag, { uuid: true, expiresAt: true });
    if (mongoPlayer && this.#hypixelService.shouldCache(mongoPlayer.expiresAt, CacheLevel.CACHE))
      return mongoPlayer.uuid;

    return this.#resolveUuid(tag, mongoPlayer?.uuid ?? null);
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
      // Two players can share a name after a rename
      .sort({ expiresAt: -1 })
      .select(selector)
      .lean()
      .exec();

    if (!mongoPlayer) return null;

    mongoPlayer.cached = true;

    return flatten(mongoPlayer);
  }
}

interface AccountProfile {
  id: string;
  name: string;
  legacy?: true;
  demo?: true;
}
