/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { GUILD_COOLDOWN_MS, UNNAMED_MEMBER_PREFIX } from "#guild";
import {
  GUILD_MASTER_PRIORITY,
  type GameId,
  type Guild,
  GuildMember,
} from "@statsify/schemas";
import { gameName } from "./names.js";
import { removeFormatting } from "@statsify/util";
import type { GuildPage } from "@statsify/contract";

function hasMemberName(
  member: GuildMember,
): member is GuildMember & { username: string; displayName: string } {
  return (
    member.username !== undefined &&
    member.displayName !== undefined &&
    !member.username.startsWith(UNNAMED_MEMBER_PREFIX)
  );
}

export function guildSummary(guild: Guild) {
  const { current, max, percent } = guild.progression;

  return {
    name: guild.name,
    nameFormatted: guild.nameFormatted,
    tagColor: guild.tagColor.code,
    description: guild.description ?? "",
    createdAt: guild.createdAt,
    exp: guild.exp,
    level: guild.level,
    progression: { current, max, percent },
    daily: guild.daily,
    weekly: guild.weekly,
    monthly: guild.monthly,
    // The stored games are keyed by game ID.
    preferredGames: guild.preferredGames.map((game) => ({
      id: game,
      name: removeFormatting(gameName(game as GameId)),
    })),
    master:
      guild.members.find(
        (member) => GuildMember.isGuildMaster(member) && hasMemberName(member),
      )?.displayName || null,
    memberCount: guild.members.length,
  };
}

export function buildGuildPage(guild: Guild): GuildPage {
  const priorities = new Map(
    guild.ranks.map((rank) => [rank.name, rank.priority]),
  );

  return {
    ...guildSummary(guild),
    scaledDaily: guild.scaledDaily,
    scaledWeekly: guild.scaledWeekly,
    scaledMonthly: guild.scaledMonthly,
    history: guild.expHistoryDays.map((day, index) => ({
      day,
      exp: guild.expHistory[index],
    })),
    expByGame: Object.entries(guild.expByGame)
      .filter(([, exp]) => exp > 0)
      .map(([id, exp]) => ({
        id,
        name: removeFormatting(gameName(id as GameId)),
        exp,
      }))
      .toSorted((a, b) => b.exp - a.exp),
    members: guild.members.filter(hasMemberName).map((member) => ({
      uuid: member.uuid,
      username: member.username,
      displayName: member.displayName,
      rank: member.rank,
      rankPriority: GuildMember.isGuildMaster(member)
        ? GUILD_MASTER_PRIORITY
        : (priorities.get(member.rank) ?? 0),
      joinTime: member.joinTime,
      questParticipation: member.questParticipation,
      daily: member.daily,
      weekly: member.weekly,
      monthly: member.monthly,
    })),
    updatedAt: guild.expiresAt - GUILD_COOLDOWN_MS,
  };
}
