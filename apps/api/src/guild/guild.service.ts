/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  CacheLevel,
  GuildNotFoundException,
  GuildQuery,
  PlayerNotFoundException,
} from "@statsify/api-client";
import { Guild, GuildMember, Player, deserialize, serialize } from "@statsify/schemas";
import { GuildLeaderboardService } from "./leaderboards/guild-leaderboard.service.js";
import { HypixelService } from "#hypixel";
import { InjectModel } from "@m8a/nestjs-typegoose";
import { Injectable } from "@nestjs/common";
import { Logger } from "@statsify/logger";
import { PlayerService } from "#player";
import { flatten } from "@statsify/util";
import type { ReturnModelType } from "@typegoose/typegoose";

type MemberName = Pick<Player, "username" | "displayName" | "guildId">;

const isNameCached = (cachedMember?: GuildMember): cachedMember is GuildMember =>
  !!cachedMember && Date.now() < cachedMember.expiresAt;

const byDayDescending = ([a]: [string, number], [b]: [string, number]) => (a < b ? 1 : -1);

@Injectable()
export class GuildService {
  readonly #logger = new Logger("GuildService");

  readonly #hypixelService: HypixelService;
  readonly #playerService: PlayerService;
  readonly #guildLeaderboardService: GuildLeaderboardService;
  readonly #guildModel: ReturnModelType<typeof Guild>;
  readonly #playerModel: ReturnModelType<typeof Player>;

  constructor(
    hypixelService: HypixelService,
    playerService: PlayerService,
    guildLeaderboardService: GuildLeaderboardService,
    @InjectModel(Guild) guildModel: ReturnModelType<typeof Guild>,
    @InjectModel(Player) playerModel: ReturnModelType<typeof Player>
  ) {
    this.#hypixelService = hypixelService;
    this.#playerService = playerService;
    this.#guildLeaderboardService = guildLeaderboardService;
    this.#guildModel = guildModel;
    this.#playerModel = playerModel;
  }

  async get(
    inputtedTag: string,
    type: GuildQuery,
    cache: CacheLevel
  ): Promise<Guild | null> {
    let [cachedGuild, tag, displayName] = await this.#getCachedGuild(inputtedTag, type);

    if (cachedGuild && this.#hypixelService.shouldCache(cachedGuild.expiresAt, cache)) {
      return {
        ...deserialize(Guild, flatten(cachedGuild)),
        cached: true,
      };
    }

    const guild = await this.#hypixelService.getGuild(
      tag,
      type.toLowerCase() as Lowercase<GuildQuery>
    );

    if (!guild) {
      await this.#handleGuildNotFound(cachedGuild, tag, type);
      throw new GuildNotFoundException(displayName);
    }

    // The cached guild isn't the one we got from the API, so merge with our saved copy of that guild instead
    if (guild.id !== cachedGuild?.id) {
      [cachedGuild] = await this.#getCachedGuild(guild.id, GuildQuery.ID);
    }

    const memberMap = Object.fromEntries(
      (cachedGuild?.members ?? []).map((member) => [member.uuid, member])
    );

    const guildExpHistory: Record<string, number> = {};
    const requireGuildId: string[] = [];

    const memberNames = await this.getMemberNames(
      guild.members
        .filter((member) => !isNameCached(memberMap[member.uuid]))
        .map((member) => member.uuid)
    );

    const fetchMembers = guild.members.map(async (member) => {
      const cacheMember = memberMap[member.uuid];

      await this.#getMemberName(member, cacheMember, memberNames.get(member.uuid));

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
      const memberDays = Object.entries(combinedExpHistory).toSorted(byDayDescending).slice(0, 30);
      for (const [index, [day, exp]] of memberDays.entries()) {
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
    const guildDays = Object.entries(guildExpHistory).toSorted(byDayDescending).slice(0, 30);
    for (const [index, [day, exp]] of guildDays.entries()) {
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

    // Cache guilds responses for 10 minutes
    guild.expiresAt = Date.now() + 600_000;

    const flatGuild = flatten(guild);
    const serializedGuild = serialize(Guild, flatGuild);

    await this.#guildModel
      .replaceOne({ id: guild.id }, serializedGuild, { upsert: true })
      .lean()
      .exec();

    await this.#guildLeaderboardService.addLeaderboards(Guild, serializedGuild, "id");

    return deserialize(Guild, flatGuild);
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

  async #handleGuildNotFound(
    cachedGuild: Guild | null,
    tag: string,
    type: GuildQuery
  ) {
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

    return await this.#guildModel.deleteOne({ id: cachedGuild.id }).lean().exec();
  }

  private async getMemberNames(uuids: string[]): Promise<Map<string, MemberName>> {
    if (uuids.length === 0) return new Map();

    const players = await this.#playerModel
      .find({ uuid: { $in: uuids } })
      .select({ uuid: true, username: true, displayName: true, guildId: true })
      .lean()
      .exec();

    return new Map(players.map((player) => [player.uuid, player]));
  }

  async #getMemberName(
    member: GuildMember,
    cachedMember?: GuildMember,
    memberName?: MemberName
  ) {
    if (isNameCached(cachedMember)) {
      member.displayName = cachedMember.displayName;
      member.username = cachedMember.username;
      member.expiresAt = cachedMember.expiresAt;
      member.guildId = cachedMember.guildId;
      return;
    }

    // CACHE_ONLY falls back to Hypixel for players Mongo doesn't have
    const player =
      memberName ??
      (await this.#playerService
        .get(member.uuid, CacheLevel.CACHE_ONLY, {
          username: true,
          displayName: true,
          guildId: true,
        })
        .catch(() => null));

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
