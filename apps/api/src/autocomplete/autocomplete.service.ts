/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AutocompleteType, MAX_AUTOCOMPLETE_CHOICES } from "@statsify/api-client";
import { Guild, Player, User } from "@statsify/schemas";
import { type GuildService, MISSING_MEMBER_NAME_PREFIX } from "#guild";
import type { PlayerSearchService } from "#player";
import type { RedisClient } from "#redis";
import { getModelForClass } from "@typegoose/typegoose";
import { mongo } from "mongoose";

const HISTORY_TTL = 14 * 86_400_000;
const PERSONAL_READ_TIMEOUT = 1000;
const MAX_TIME_EXPIRED_CODE = 50;

function rankNames(query: string, personal: string[], global: string[]) {
  const prefix = query.toLowerCase();
  const seen = new Set<string>();
  const names: string[] = [];

  const matches = personal.filter((name) => name.toLowerCase().startsWith(prefix));

  for (const name of [...matches, ...global]) {
    const lower = name.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    names.push(name);
  }

  const exact = names.findIndex((name) => name.toLowerCase() === prefix);
  if (exact > 0) names.unshift(...names.splice(exact, 1));

  return names.slice(0, MAX_AUTOCOMPLETE_CHOICES);
}

const historyKey = (type: AutocompleteType, id: string) => `autocomplete:history:${type}:${id}`;

export class AutocompleteService {
  readonly #redis: RedisClient;
  readonly #playerSearchService: PlayerSearchService;
  readonly #guildService: GuildService;
  readonly #userModel = getModelForClass(User);
  readonly #playerModel = getModelForClass(Player);
  readonly #guildModel = getModelForClass(Guild);

  constructor(
    redis: RedisClient,
    playerSearchService: PlayerSearchService,
    guildService: GuildService
  ) {
    this.#redis = redis;
    this.#playerSearchService = playerSearchService;
    this.#guildService = guildService;
  }

  suggest(type: AutocompleteType, id: string, query: string): Promise<string[]> {
    if (type === AutocompleteType.GUILD) return this.#suggestGuilds(id, query);
    return this.#suggestPlayers(id, query);
  }

  async record(type: AutocompleteType, id: string, name: string) {
    const stored = await this.#findStoredName(type, name);
    if (!stored) return;

    const key = historyKey(type, id);

    await this.#redis
      .multi()
      .zAdd(key, { score: Date.now(), value: stored })
      .zRemRangeByRank(key, 0, -MAX_AUTOCOMPLETE_CHOICES - 1)
      .pExpire(key, HISTORY_TTL)
      .execAsPipeline();
  }

  async clear(id: string) {
    await this.#redis.del([
      historyKey(AutocompleteType.PLAYER, id),
      historyKey(AutocompleteType.GUILD, id),
    ]);
  }

  async #suggestPlayers(id: string, query: string) {
    const [history, guild, global] = await Promise.all([
      this.#getHistory(AutocompleteType.PLAYER, id),
      this.#getLinkedGuild(id),
      query ? this.#playerSearchService.get(query) : [],
    ]);

    const guildmates = (guild?.members ?? [])
      .map((member) => member.username)
      .filter(
        (username): username is string =>
          !!username && !username.startsWith(MISSING_MEMBER_NAME_PREFIX)
      )
      .sort((a, b) => a.localeCompare(b));

    return rankNames(query, [...history, ...guildmates], global);
  }

  async #suggestGuilds(id: string, query: string) {
    const [history, guild, global] = await Promise.all([
      this.#getHistory(AutocompleteType.GUILD, id),
      this.#getLinkedGuild(id),
      this.#guildService.search(query),
    ]);

    return rankNames(query, guild ? [...history, guild.name] : history, global);
  }

  #getHistory(type: AutocompleteType, id: string) {
    return this.#redis.zRange(historyKey(type, id), "+inf", Date.now() - HISTORY_TTL, {
      BY: "SCORE",
      REV: true,
    });
  }

  async #findStoredName(type: AutocompleteType, name: string) {
    const lower = name.toLowerCase();

    if (type === AutocompleteType.PLAYER) {
      const player = await this.#playerModel
        .findOne({ usernameToLower: lower })
        .select({ username: true })
        .lean()
        .exec();

      return player?.username;
    }

    const guild = await this.#guildModel
      .findOne({ nameToLower: lower })
      .select({ name: true })
      .lean()
      .exec();

    return guild?.name;
  }

  #getLinkedGuild(id: string) {
    return this.#findLinkedGuild(id).catch((error) => {
      if (error instanceof mongo.MongoServerError && error.code === MAX_TIME_EXPIRED_CODE)
        return null;
      throw error;
    });
  }

  async #findLinkedGuild(id: string) {
    const user = await this.#userModel
      .findOne({ id })
      .select({ uuid: true })
      .maxTimeMS(PERSONAL_READ_TIMEOUT)
      .lean()
      .exec();

    if (!user?.uuid) return null;

    const player = await this.#playerModel
      .findOne({ uuid: user.uuid })
      .select({ guildId: true })
      .maxTimeMS(PERSONAL_READ_TIMEOUT)
      .lean()
      .exec();

    if (!player?.guildId) return null;

    const guild = await this.#guildModel
      .findOne({ id: player.guildId })
      .select({ name: true, "members.uuid": true, "members.username": true })
      .maxTimeMS(PERSONAL_READ_TIMEOUT)
      .lean()
      .exec();

    if (!guild?.members.some((member) => member.uuid === user.uuid)) return null;

    return guild;
  }
}
