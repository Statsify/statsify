/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  CacheLevel,
  GUILD_CACHE_DURATION,
  GuildNotFoundException,
  GuildQuery,
  HypixelUnavailableException,
  PlayerNotFoundException,
} from "@statsify/api-client";
import { Guild, GuildMember, Player, deserialize, serialize } from "@statsify/schemas";
import { GuildLeaderboardService } from "./leaderboards/guild-leaderboard.service.ts";
import { HypixelService } from "#hypixel";
import { Logger } from "@statsify/logger";
import { PlayerService } from "#player";
import type { RedisClient } from "#redis";
import { flatten } from "@statsify/util";
import { getModelForClass } from "@typegoose/typegoose";

const guildlessKey = (uuid: string) => `guildless:${uuid}`;

export class GuildService {
  readonly #logger = new Logger("GuildService");

  readonly #hypixelService: HypixelService;
  readonly #playerService: PlayerService;
  readonly #guildLeaderboardService: GuildLeaderboardService;
  readonly #redis: RedisClient;
  readonly #guildModel = getModelForClass(Guild);
  readonly #playerModel = getModelForClass(Player);

  constructor(
    hypixelService: HypixelService,
    playerService: PlayerService,
    guildLeaderboardService: GuildLeaderboardService,
    redis: RedisClient
  ) {
    this.#hypixelService = hypixelService;
    this.#playerService = playerService;
    this.#guildLeaderboardService = guildLeaderboardService;
    this.#redis = redis;
  }

  async get(
    inputtedTag: string,
    type: GuildQuery,
    cache: CacheLevel
  ): Promise<{ guild: Guild; hypixelUnavailable: boolean }> {
    const [cachedGuild, tag, displayName] = await this.#getCachedGuild(inputtedTag, type);

    // A player's saved guild id isn't cleared when they leave
    const listsPlayer =
      type !== GuildQuery.PLAYER || cachedGuild?.members.some((member) => member.uuid === tag);

    if (
      cachedGuild &&
      listsPlayer &&
      this.#hypixelService.shouldCache(cachedGuild.expiresAt, cache)
    ) {
      return { guild: this.#fromCache(cachedGuild), hypixelUnavailable: false };
    }

    if (
      type === GuildQuery.PLAYER &&
      !cachedGuild &&
      cache !== CacheLevel.LIVE &&
      (await this.#redis.exists(guildlessKey(tag))) > 0
    ) {
      throw new GuildNotFoundException(displayName);
    }

    // When we find a cachedGuild by name, query Hypixel by its id instead.
    // This ensures the guild still exists and handles cases where it was renamed and if no guild is found then we can safely delete it.
    const askedByStoredId = cachedGuild !== null && type === GuildQuery.NAME;
    const [query, queryType] = askedByStoredId ? [cachedGuild.id, GuildQuery.ID] : [tag, type];

    let guild: Guild | null;

    try {
      guild = await this.#hypixelService.getGuild(
        query,
        queryType.toLowerCase() as Lowercase<GuildQuery>
      );
    } catch (error) {
      if (!cachedGuild || !listsPlayer || !(error instanceof HypixelUnavailableException)) {
        throw error;
      }
      return { guild: this.#fromCache(cachedGuild), hypixelUnavailable: true };
    }

    if (askedByStoredId && guild?.nameToLower !== tag) {
      if (guild) await this.#save(guild, cachedGuild);
      else await this.#handleGuildNotFound(cachedGuild, tag, type);
      return this.get(inputtedTag, type, cache);
    }

    if (!guild) {
      if (type === GuildQuery.PLAYER) {
        await this.#redis.set(guildlessKey(tag), 1, {
          expiration: { type: "PX", value: GUILD_CACHE_DURATION },
        });
      }
      await this.#handleGuildNotFound(cachedGuild, tag, type);
      throw new GuildNotFoundException(displayName);
    }

    return { guild: await this.#save(guild, cachedGuild), hypixelUnavailable: false };
  }

  async #save(guild: Guild, cachedGuild: Guild | null) {
    // The cached guild isn't the one we got from the API, so merge with our saved copy of that guild instead
    const [savedGuild] =
      guild.id === cachedGuild?.id
        ? [cachedGuild]
        : await this.#getCachedGuild(guild.id, GuildQuery.ID);

    const memberMap = Object.fromEntries(
      (savedGuild?.members ?? []).map((member) => [member.uuid, member])
    );

    const guildExpHistory: Record<string, number> = {};
    const requireGuildId: string[] = [];

    const fetchMembers = guild.members.map(async (member) => {
      const cacheMember = memberMap[member.uuid];

      await this.#getMemberName(member, cacheMember);

      // These members will need their player document updated with the correct guild id
      if (member.guildId !== guild.id) {
        requireGuildId.push(member.uuid);
        member.guildId = guild.id;
      }

      // Merge the exp history from hypixel and the cached guild
      const combinedExpHistory = {
        ...cacheMember?.expHistoryDays?.reduce(
          (acc, day, index) => {
            acc[day] = cacheMember.expHistory[index];
            return acc;
          },
          {} as Record<string, number>
        ),
        ...Object.fromEntries(
          member.expHistoryDays.map((day, index) => [day, member.expHistory[index]])
        ),
      };

      // Add all the days to the guild total exp history
      for (const [index, [day, exp]] of Object.entries(combinedExpHistory)
        .toSorted()
        .toReversed()
        .slice(0, 30)
        .entries()) {
        member.expHistory[index] = exp;
        member.expHistoryDays[index] = day;
        guildExpHistory[day] = guildExpHistory[day] ? guildExpHistory[day] + exp : exp;
        member.monthly += exp;
      }

      guild.questParticipation = guild.questParticipation + member.questParticipation;

      return member;
    });

    guild.members = await Promise.all(fetchMembers);

    await this.#playerModel
      .updateMany({ uuid: { $in: requireGuildId } }, { guildId: guild.id })
      .lean()
      .exec();

    // Get scaled gexp
    for (const [index, [day, exp]] of Object.entries(guildExpHistory)
      .toSorted()
      .toReversed()
      .slice(0, 30)
      .entries()) {
      const scaled = this.#scaleGexp(exp);

      guild.expHistory[index] = exp;
      guild.expHistoryDays[index] = day;
      guild.scaledExpHistory[index] = scaled;

      if (index === 0) {
        guild.daily = exp;
        guild.scaledDaily = scaled;
      }

      if (index < 7) {
        guild.weekly += exp;
        guild.scaledWeekly += scaled;
      }

      guild.monthly += exp;
      guild.scaledMonthly += scaled;
    }

    guild.expiresAt = Date.now() + GUILD_CACHE_DURATION;

    const flatGuild = flatten(guild);
    const serializedGuild = serialize(Guild, flatGuild);

    await this.#guildModel
      .replaceOne({ id: guild.id }, serializedGuild, { upsert: true })
      .lean()
      .exec();

    await this.#guildLeaderboardService.addLeaderboards(Guild, serializedGuild, "id");

    return deserialize(Guild, flatGuild);
  }

  #fromCache(cachedGuild: Guild): Guild {
    return { ...deserialize(Guild, flatten(cachedGuild)), cached: true };
  }

  async #getCachedGuild(
    tag: string,
    type: GuildQuery
  ): Promise<[guild: Guild | null, tag: string, displayName?: string]> {
    tag = tag.toLowerCase();

    if (type === GuildQuery.PLAYER) {
      const player = await this.#playerService.get(tag, CacheLevel.CACHE_ONLY, {
        uuid: true,
        displayName: true,
        guildId: true,
      });

      if (!player) throw new PlayerNotFoundException();

      if (!player.guildId) return [null, player.uuid, player.displayName];

      const guild = (await this.#guildModel
        .findOne()
        .where("id")
        .equals(player.guildId)
        .lean()
        .exec()) as Guild;

      return [guild, player.uuid, player.displayName];
    }

    const guild = (await this.#guildModel
      .findOne()
      .where(type === GuildQuery.ID ? "id" : "nameToLower")
      .equals(tag)
      .lean()
      .exec()) as Guild;

    return [guild, tag];
  }

  async #handleGuildNotFound(cachedGuild: Guild | null, tag: string, type: GuildQuery) {
    // There is nothing to delete so just escape
    if (!cachedGuild) return;

    if (type === GuildQuery.PLAYER) {
      // Remove this guild id from the player document, because the player is no longer in the guild
      return await this.#playerModel
        .updateOne({ $unset: { guildId: "" } })
        .where("uuid")
        .equals(tag)
        .lean()
        .exec();
    }

    await this.#guildLeaderboardService.addLeaderboards(Guild, flatten(cachedGuild), "id", true);
    return await this.#guildModel.deleteOne({ id: cachedGuild.id }).lean().exec();
  }

  async #getMemberName(member: GuildMember, cachedMember?: GuildMember) {
    if (cachedMember && Date.now() < cachedMember.expiresAt) {
      member.displayName = cachedMember.displayName;
      member.username = cachedMember.username;
      member.expiresAt = cachedMember.expiresAt;
      member.guildId = cachedMember.guildId;
      return;
    }

    const player = await this.#playerService
      .get(member.uuid, CacheLevel.CACHE_ONLY, {
        username: true,
        displayName: true,
        guildId: true,
      })
      .catch(() => null);

    if (player) {
      member.username = player.username;
      member.displayName = player.displayName;
      member.guildId = player.guildId;

      // Cache names for a day
      member.expiresAt = Date.now() + 86_400_000;
      return;
    }

    if (!member.username) {
      this.#logger.error(`Could not get username data for: ${member.uuid}`);

      member.username = `ERROR ${member.uuid}`;
      member.displayName = member.username;

      // Try again in 10 minutes
      member.expiresAt = Date.now() + 600_000;
    }
  }

  #scaleGexp(exp: number) {
    if (exp <= 200_000) return exp;
    if (exp <= 700_000) return (exp - 200_000) / 10 + 200_000;
    return Math.round((exp - 700_000) / 33 + 250_000);
  }
}
