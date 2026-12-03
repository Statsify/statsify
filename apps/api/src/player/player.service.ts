/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type APIData,
  type Circular,
  type Flatten,
  flatten,
} from "@statsify/util";
import {
  CacheLevel,
  HypixelUnavailableException,
  PLAYER_CACHE_TIME_MS,
  PlayerNotFoundException,
  StatusNotFoundException,
} from "@statsify/api-client";
import { HypixelService, keepAliveAgent } from "#hypixel";
import {
  Inject,
  Injectable,
  NotFoundException,
  forwardRef,
} from "@nestjs/common";
import { InjectModel } from "@m8a/nestjs-typegoose";
import { Player, deserialize, serialize } from "@statsify/schemas";
import { PlayerLeaderboardService } from "./leaderboards/player-leaderboard.service.js";
import {
  PlayerSearchService,
  RedisPlayer,
} from "./search/player-search.service.js";
import { fetch } from "undici";
import type { ReturnModelType } from "@typegoose/typegoose";

type PlayerModel = ReturnModelType<typeof Player>;

export const MOJANG_REQUEST_TIMEOUT = 5_000;

interface PlayerLookup {
  player: Player | null;
  hypixelError?: HypixelUnavailableException;
}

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
    @InjectModel(Player) playerModel: PlayerModel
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
    const { player } = await this.getWithFallback(tag, cacheLevel, selector);
    return player;
  }

  /**
   * Throws a HypixelUnavailableException when Hypixel failed and there is no cached player.
   */
  public async getWithFallback(
    tag: string,
    cacheLevel: CacheLevel,
    selector?: Record<string, boolean>
  ): Promise<PlayerLookup> {
    // ensure we have all the necessary data to replace the player document if we don't do a cache only request
    if (selector && Object.keys(selector).length > 0) {
      selector.uuid = true;
      selector.username = true;
      selector.usernameToLower = true;
      selector.guildId = true;
      selector.sessionReset = true;
      selector.expiresAt = true;
    }

    const mongoPlayer = await this.#findMongoDocument(tag, selector);

    if (
      mongoPlayer &&
      this.#hypixelService.shouldCache(mongoPlayer.expiresAt, cacheLevel)
    ) {
      return { player: deserialize(Player, mongoPlayer) };
    }

    const uuid = mongoPlayer?.uuid ?? (await this.resolveUuid(tag));
    if (!uuid) return { player: null };

    let player: Player | null;

    try {
      player = await this.#hypixelService.getPlayer(uuid);
    } catch (error) {
      if (!mongoPlayer || !(error instanceof HypixelUnavailableException)) throw error;

      return {
        player: deserialize(Player, mongoPlayer),
        hypixelError: error,
      };
    }

    if (player) {
      player.expiresAt = Date.now() + PLAYER_CACHE_TIME_MS;
      player.sessionReset = mongoPlayer?.sessionReset;
      player.guildId = mongoPlayer?.guildId;

      if (mongoPlayer && mongoPlayer.username !== player.username)
        await this.#playerSearchService.delete(mongoPlayer.username);

      const flatPlayer = await this.saveOne(player, true);

      // The save moved the renamed owner's doc off the name, so the retry finds its new owner
      if (
        tag.length <= 16 &&
        mongoPlayer &&
        mongoPlayer.usernameToLower !== player.usernameToLower
      ) {
        return this.getWithFallback(tag, cacheLevel, selector);
      }

      flatPlayer.isNew = !mongoPlayer;

      return { player: deserialize(Player, flatPlayer) };
    } else if (mongoPlayer) {
      return { player: deserialize(Player, mongoPlayer) };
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
    player.expiresAt = Date.now() + PLAYER_CACHE_TIME_MS;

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
    const player = await this.get(tag, CacheLevel.CACHE, {
      uuid: true,
      displayName: true,
      prefixName: true,
      status: true,
    });

    if (!player) throw new NotFoundException("player");

    const [status, games] = await Promise.all([
      this.#hypixelService.getStatus(player.uuid),
      this.#hypixelService.getRecentGames(player.uuid).catch((error) => {
        if (error instanceof HypixelUnavailableException) return [];
        throw error;
      }),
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
        Player,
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
    const serializedPlayer = serialize<Player>(Player, flatPlayer);

    const promises = [
      this.#playerModel
        .replaceOne({ uuid: player.uuid }, serializedPlayer, { upsert: true })
        .exec(),
      this.#playerLeaderboardService.addLeaderboards(
        Player,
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

  async getUuid(username: string): Promise<string> {
    const url = `https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(username)}`;

    const response = await fetch(url, {
      dispatcher: keepAliveAgent,
      signal: AbortSignal.timeout(MOJANG_REQUEST_TIMEOUT),
    });

    // A name with characters Minecraft doesn't allow answers 400
    if (response.status === 400 || response.status === 404) throw new PlayerNotFoundException();
    if (!response.ok) throw new Error(`Fetching ${url} failed with status code ${response.status}`);

    const data = (await response.json()) as AccountProfile;
    return data.id;
  }

  private async resolveUuid(tag: string): Promise<string | null> {
    if (tag.length > 16) return tag;

    try {
      return await this.getUuid(tag);
    } catch (error) {
      if (error instanceof PlayerNotFoundException) return null;
      throw error;
    }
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

interface AccountProfile {
  id: string;
  name: string;
  legacy?: true;
  demo?: true;
}
