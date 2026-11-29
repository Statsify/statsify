/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type APIData,
  type Circular,
  type Flatten,
  flatten,
  isUuid,
  normalizeUuid,
} from "@statsify/util";
import { CacheLevel, PlayerNotFoundException, StatusNotFoundException } from "@statsify/api-client";
import { HttpService } from "@nestjs/axios";
import { HypixelService } from "#hypixel";
import {
  Inject,
  Injectable,
  InternalServerErrorException,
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
import { catchError, lastValueFrom, map } from "rxjs";
import type { ReturnModelType } from "@typegoose/typegoose";

type PlayerModel = ReturnModelType<typeof Player>;

/** `PlayerService.get` refreshes a player from Hypixel at most once per this cooldown. */
export const PLAYER_COOLDOWN_MS = 120_000;

@Injectable()
export class PlayerService {
  public constructor(
    private readonly hypixelService: HypixelService,
    @Inject(forwardRef(() => PlayerLeaderboardService))
    private readonly playerLeaderboardService: Circular<PlayerLeaderboardService>,
    private readonly playerSearchService: PlayerSearchService,
    @InjectModel(Player) private readonly playerModel: PlayerModel,
    private readonly httpService: HttpService
  ) {}

  /**
   *
   * @param tag UUID or username
   * @param cacheLevel What type of data to return (cached/live)
   * @param selector (optional) A mongo selector to select specific fields
   * @param options.throwOnHypixelError (optional) For a player that isn't stored, reject with
   * `HypixelUnavailableError` when Hypixel doesn't answer, instead of returning `null` as for an unknown player
   */
  public async get(
    tag: string,
    cacheLevel: CacheLevel,
    selector?: Record<string, boolean>,
    { throwOnHypixelError = false }: { throwOnHypixelError?: boolean } = {}
  ): Promise<Player | null> {
    // ensure we have all the necessary data to replace the player document if we don't do a cache only request
    if (selector && Object.keys(selector).length > 0) {
      selector.uuid = true;
      selector.username = true;
      selector.guildId = true;
      selector.sessionReset = true;
      selector.expiresAt = true;
    }

    const mongoPlayer = await this.findMongoDocument(tag, selector);

    if (
      mongoPlayer &&
      this.hypixelService.shouldCache(mongoPlayer.expiresAt, cacheLevel)
    ) {
      return deserialize(Player, mongoPlayer);
    }

    // A stored player still falls back to Mongo below, so only an unknown one needs the error.
    const player = await this.hypixelService.getPlayer(mongoPlayer?.uuid ?? tag, {
      throwOnError: throwOnHypixelError && !mongoPlayer,
    });

    if (player) {
      player.expiresAt = Date.now() + PLAYER_COOLDOWN_MS;
      player.sessionReset = mongoPlayer?.sessionReset;
      player.guildId = mongoPlayer?.guildId;

      if (mongoPlayer && mongoPlayer.username !== player.username)
        await this.playerSearchService.delete(mongoPlayer.username);

      const flatPlayer = await this.saveOne(player, true);

      flatPlayer.isNew = !mongoPlayer;

      return deserialize(Player, flatPlayer);
    } else if (mongoPlayer) {
      return deserialize(Player, mongoPlayer);
    }

    return null;
  }

  /** A stored player, never one from Hypixel: `get` with `CacheLevel.CACHE_ONLY` still asks Hypixel for one that isn't stored. */
  public async getStored(tag: string, selector?: Record<string, boolean>): Promise<Player | null> {
    const player = await this.findMongoDocument(tag, selector);
    return player && deserialize(Player, player);
  }

  public async getDisplayNames(usernames: string[]): Promise<Map<string, string>> {
    const players: Pick<Player, "usernameToLower" | "displayName">[] = await this.playerModel
      .find({ usernameToLower: { $in: usernames.map((name) => name.toLowerCase()) } })
      .select({ _id: false, usernameToLower: true, displayName: true })
      .lean()
      .exec();

    return new Map(players.map((player) => [player.usernameToLower, player.displayName]));
  }

  public async update(data: APIData) {
    const player = new Player(data);

    const mongoPlayer = await this.findMongoDocument(player.uuid, {
      username: true,
      guildId: true,
    });

    if (mongoPlayer && mongoPlayer.username !== player.username)
      await this.playerSearchService.delete(mongoPlayer.username);

    player.guildId = mongoPlayer?.guildId;
    player.expiresAt = Date.now() + PLAYER_COOLDOWN_MS;

    return this.saveOne(player, false);
  }

  public getPlayers(start: number, end: number) {
    return this.playerLeaderboardService["getLeaderboardFromRedis"](
      Player,
      "stats.general.networkExp",
      start,
      end
    );
  }

  public async getStatus(tag: string) {
    const player = await this.get(tag, CacheLevel.CACHE, {
      uuid: true,
      displayName: true,
      prefixName: true,
      status: true,
    });

    if (!player) throw new NotFoundException("player");

    const [status, games] = await Promise.all([
      this.hypixelService.getStatus(player.uuid),
      this.hypixelService.getRecentGames(player.uuid),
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
  public async delete(tag: string) {
    const player = await this.findMongoDocument(tag, {});

    if (!player) return false;

    await Promise.all([
      this.playerModel.deleteOne({ uuid: player.uuid }).exec(),
      this.playerSearchService.delete(player.username),
      this.playerLeaderboardService.addLeaderboards(
        Player,
        player,
        "uuid",
        true
      ),
    ]);

    return true;
  }

  public async saveOne(player: Player, registerAutocomplete: boolean) {
    // Serialize and flatten the player
    const flatPlayer = flatten(player);
    const serializedPlayer = serialize<Player>(Player, flatPlayer);

    const promises = [
      this.playerModel
        .replaceOne({ uuid: player.uuid }, serializedPlayer, { upsert: true })
        .exec(),
      this.playerLeaderboardService.addLeaderboards(
        Player,
        flatPlayer,
        "uuid",
        false
      ),
    ];

    if (registerAutocomplete)
      promises.push(this.playerSearchService.add(flatPlayer as RedisPlayer));

    await Promise.all(promises);
    return flatPlayer;
  }

  public getUuid(username: string): Promise<string> {
    return lastValueFrom(
      this.httpService.get(`https://api.mojang.com/users/profiles/minecraft/${username}`).pipe(
        map((response) => response.data as AccountProfile),
        map((data) => data.id),
        catchError((error) => {
          if (error.response?.status === 404) throw new PlayerNotFoundException();
          // Ratelimited
          if (error.response?.status === 429) throw new InternalServerErrorException();

          // Unknown
          throw new InternalServerErrorException();
        })
      )
    );
  }

  private async findMongoDocument(
    tag: string,
    selector: Record<string, boolean> = {}
  ): Promise<Flatten<Player> | null> {
    const byUuid = isUuid(tag);

    const mongoPlayer: Player | null = await this.playerModel
      .findOne()
      .where(byUuid ? "uuid" : "usernameToLower")
      .equals(byUuid ? normalizeUuid(tag) : tag.toLowerCase())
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
