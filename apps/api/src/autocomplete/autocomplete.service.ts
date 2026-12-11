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
import { Logger } from "@statsify/logger";
import type { PlayerSearchService } from "#player";
import type { RedisClient } from "#redis";
import { getModelForClass } from "@typegoose/typegoose";

const HISTORY_TTL = 14 * 86_400_000;
const LOOKUP_HALF_LIFE = 3 * 86_400_000;
const LOOKUPS_PER_NAME = 10;
const PERSONAL_READ_TIMEOUT = 1000;

interface HistoryEntry {
  name: string;
  lookups: number[];
}

function sortByFrecency(entries: HistoryEntry[], now: number) {
  return entries
    .map((entry) => ({
      entry,
      score: entry.lookups.reduce(
        (score, time) => score + 0.5 ** ((now - time) / LOOKUP_HALF_LIFE),
        0
      ),
    }))
    .sort((a, b) => b.score - a.score)
    .map(({ entry }) => entry);
}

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
  readonly #logger = new Logger("AutocompleteService");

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
    const now = Date.now();

    const [stored, entries] = await Promise.all([
      this.#findStoredName(type, name),
      this.#readHistory(type, id, now),
    ]);

    if (!stored) return;

    const previous = entries.find((entry) => entry.name === stored)?.lookups ?? [];
    const recorded = { name: stored, lookups: [now, ...previous].slice(0, LOOKUPS_PER_NAME) };
    const others = sortByFrecency(
      entries.filter((entry) => entry.name !== stored),
      now
    );

    const history = [recorded, ...others.slice(0, MAX_AUTOCOMPLETE_CHOICES - 1)];

    await this.#redis.set(historyKey(type, id), JSON.stringify(history), {
      expiration: { type: "PX", value: HISTORY_TTL },
    });
  }

  async clear(id: string) {
    await this.#redis.del([
      historyKey(AutocompleteType.PLAYER, id),
      historyKey(AutocompleteType.GUILD, id),
    ]);
  }

  async #suggestPlayers(id: string, query: string) {
    const [history, guild, global] = await Promise.all([
      this.#orEmpty(this.#getHistory(AutocompleteType.PLAYER, id), []),
      this.#orEmpty(this.#getLinkedGuild(id), null),
      query ? this.#orEmpty(this.#playerSearchService.get(query), []) : [],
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
      this.#orEmpty(this.#getHistory(AutocompleteType.GUILD, id), []),
      this.#orEmpty(this.#getLinkedGuild(id), null),
      this.#orEmpty(this.#guildService.search(query), []),
    ]);

    return rankNames(query, guild ? [...history, guild.name] : history, global);
  }

  #orEmpty<T>(read: Promise<T>, empty: T) {
    return read.catch((error) => {
      this.#logger.error(error);
      return empty;
    });
  }

  async #getHistory(type: AutocompleteType, id: string) {
    const now = Date.now();
    const entries = await this.#readHistory(type, id, now);
    return sortByFrecency(entries, now).map((entry) => entry.name);
  }

  async #readHistory(type: AutocompleteType, id: string, now: number) {
    const raw = await this.#redis.get(historyKey(type, id));
    if (!raw) return [];

    return (JSON.parse(raw) as HistoryEntry[])
      .map((entry) => ({
        ...entry,
        lookups: entry.lookups.filter((time) => now - time < HISTORY_TTL),
      }))
      .filter((entry) => entry.lookups.length > 0);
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

  async #getLinkedGuild(id: string) {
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
