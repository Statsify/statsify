/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { deserialize, Guild, GuildMember, serialize } from "@statsify/schemas";
import type { AppContext } from "../orpc.ts";
import {
  type GuildInput,
  type HydratedGuildInput,
  CacheLevel,
  GuildNotFoundError,
  GuildSearchBy,
  HypixelUnavailableError,
  PlayerNotFoundError,
  PlayerNotInGuildError,
  PlayerSearchBy,
} from "@statsify/contract";
import { flatten, type Flatten } from "@statsify/util";
import { fetchGuild, HypixelErrorKind, shouldCache } from "../hypixel.ts";
import { getPlayer, PLAYER_CACHE_TIME } from "../players/service.ts";
import { addLeaderboards } from "../leaderboards/leaderboard.service.ts";
import { err, ok, safeTry, type Result } from "neverthrow";
import { Logger } from "@statsify/logger";

export const GUILD_CACHE_TIME = 600_000;

export async function getGuild(
  ctx: AppContext,
  input: GuildInput,
  cacheLevel: CacheLevel
): Promise<
  Result<
    Guild,
    PlayerNotFoundError | PlayerNotInGuildError | HypixelUnavailableError | GuildNotFoundError
  >
> {
  return safeTry(async function* () {
    const hydratedInput = yield* await hydrateGuildInput(ctx, input);
    let cachedGuild = await getCachedGuild(ctx, hydratedInput);

    if (cachedGuild && shouldCache(cachedGuild.expiresAt, cacheLevel)) {
      return ok(deserialize(Guild, flatten(cachedGuild)));
    }

    const guildResult = await fetchGuild(hydratedInput);

    if (guildResult.isErr()) {
      const error = guildResult.error;

      if (error.kind === HypixelErrorKind.NotFound) {
        if (cachedGuild) await handleGuildNotFound(ctx, hydratedInput, cachedGuild);
        return err(new GuildNotFoundError());
      }

      if (cachedGuild) return ok(deserialize(Guild, flatten(cachedGuild)));
      return err(new HypixelUnavailableError({ cause: error }));
    }

    const guild = guildResult.value;

    // The cached guild isn't the one we got from the API, so merge with our saved copy of that guild instead
    // This could happen if players switch guilds or a guild renames
    if (cachedGuild && guild.id !== cachedGuild.id) {
      cachedGuild = await getCachedGuild(ctx, { kind: GuildSearchBy.Id, id: guild.id });
    }

    // these need to run one after another since there could be players who
    // only get searched through fetching member names
    await fetchMemberNames(ctx, guild);
    await syncMemberGuildIds(ctx, guild);

    const cachedMembers = new Map(
      (cachedGuild?.members ?? []).map((member) => [member.uuid, member])
    );

    const guildExpHistory: Record<string, number> = {};

    for (const member of guild.members) {
      const cachedMember = cachedMembers.get(member.uuid);
      mergeMemberExpHistory(member, cachedMember);

      for (let index = 0; index < member.expHistoryDays.length; index++) {
        const day = member.expHistoryDays[index];
        const exp = member.expHistory[index];
        guildExpHistory[day] ??= 0;
        guildExpHistory[day] += exp;
      }

      guild.questParticipation += member.questParticipation;
    }

    // Get scaled gexp
    for (const [index, [day, exp]] of Object.entries(guildExpHistory)
      .toSorted()
      .toReversed()
      .slice(0, 30)
      .entries()) {
      const scaled = scaleGexp(exp);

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

    guild.expiresAt = Date.now() + GUILD_CACHE_TIME;

    const flatGuild = await saveGuild(ctx, guild);
    return ok(deserialize(Guild, flatGuild));
  });
}

async function saveGuild(ctx: AppContext, guild: Guild): Promise<Flatten<Guild>> {
  const flatGuild = flatten(guild);
  const serializedGuild = serialize(Guild, flatGuild);

  await Promise.all([
    ctx.guilds.replaceOne({ id: guild.id }, serializedGuild, { upsert: true }).exec(),
    addLeaderboards(ctx, Guild, serializedGuild, "id"),
  ]);

  return flatGuild;
}

async function hydrateGuildInput(
  ctx: AppContext,
  input: GuildInput
): Promise<Result<HydratedGuildInput, PlayerNotFoundError | HypixelUnavailableError>> {
  if (input.kind !== GuildSearchBy.Player) {
    return ok(input);
  }

  return safeTry(async function* () {
    const player = yield* await getPlayer(ctx, input.slug, CacheLevel.CacheOnly, {
      uuid: true,
      displayName: true,
      guildId: true,
    });

    return ok({
      kind: GuildSearchBy.Player,
      uuid: player.uuid,
      displayName: player.displayName,
      guildId: player.guildId,
    });
  });
}

function guildFilters(input: HydratedGuildInput) {
  switch (input.kind) {
    case GuildSearchBy.Id:
      return { id: input.id };
    case GuildSearchBy.Name:
      return { nameToLower: input.name.toLowerCase() };
    case GuildSearchBy.Player:
      // TODO: make guildId required in the type somehow
      return { id: input.guildId };
  }
}

async function getCachedGuild(
  ctx: AppContext,
  input: HydratedGuildInput
): Promise<Guild | undefined> {
  const guild = await ctx.guilds.findOne(guildFilters(input)).lean().exec();
  if (!guild) return undefined;

  guild.cached = true;
  return guild;
}

const GUILD_MEMBER_NAME_CACHE_TIME = 86_400_000;
const logger = new Logger("GuildLogger");

async function fetchMemberNames(ctx: AppContext, guild: Guild) {
  // fetch player name information
  const playerDocuments = await ctx.players
    .find({ uuid: { $in: guild.members.map((member) => member.uuid) } })
    .select({ uuid: true, displayName: true, username: true, expiresAt: true })
    .lean()
    .exec();

  const now = Date.now();

  const freshPlayerDocuments = playerDocuments.filter((player) => {
    const updatedAt = player.expiresAt - PLAYER_CACHE_TIME;
    return now <= updatedAt + GUILD_MEMBER_NAME_CACHE_TIME;
  });

  const freshPlayerMap = new Map<
    string,
    { uuid: string; displayName: string; username: string; expiresAt: number }
  >(freshPlayerDocuments.map((player) => [player.uuid, player]));

  const staleOrMissingMembers: GuildMember[] = [];

  for (const member of guild.members) {
    const player = freshPlayerMap.get(member.uuid);

    if (!player) {
      staleOrMissingMembers.push(member);
      continue;
    }

    member.displayName = player.displayName;
    member.username = player.username;
  }

  if (staleOrMissingMembers.length === 0) return;

  // fetch live data for players who haven't been updated within a day or are missing from the db
  const results = await Promise.all(
    staleOrMissingMembers.map(async (member) => {
      const player = await getPlayer(
        ctx,
        { kind: PlayerSearchBy.Id, id: member.uuid },
        CacheLevel.Live,
        { uuid: true, displayName: true, username: true }
      );

      return { member, player };
    })
  );

  for (const { member, player: playerResult } of results) {
    if (playerResult.isOk()) {
      const player = playerResult.value;
      member.username = player.username;
      member.displayName = player.displayName;
    } else {
      logger.error(`Could not get username data for: ${member.uuid}`);
      member.username = `ERROR ${member.uuid}`;
      member.displayName = member.username;
    }
  }
}

function mergeMemberExpHistory(member: GuildMember, cachedMember: GuildMember | undefined) {
  // Merge the exp history from hypixel and the cached guild
  const combinedExpHistory = {
    ...cachedMember?.expHistoryDays?.reduce(
      (acc, day, index) => {
        acc[day] = cachedMember.expHistory[index];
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
    member.monthly += exp;
  }
}

async function syncMemberGuildIds(ctx: AppContext, guild: Guild) {
  const memberIds = guild.members.map((member) => member.uuid);

  await ctx.players.bulkWrite(
    [
      // remove guildId from player document of anyone who isn't in the guild anymore
      {
        updateMany: {
          filter: { guildId: guild.id, uuid: { $nin: memberIds } },
          update: { $unset: { guildId: true } },
        },
      },
      // add guildId to player documents of anyone in the guild
      {
        updateMany: {
          filter: { uuid: { $in: memberIds } },
          update: { $set: { guildId: guild.id } },
        },
      },
    ],
    { ordered: false }
  );
}

async function deleteGuild(ctx: AppContext, cachedGuild: Guild) {
  await Promise.all([
    ctx.guilds.deleteOne({ id: cachedGuild.id }).exec(),
    ctx.players.updateMany({ guildId: cachedGuild.id }, { $unset: { guildId: true } }).exec(),
    addLeaderboards(ctx, Guild, flatten(cachedGuild), "id", true),
  ]);
}

async function handleGuildNotFound(ctx: AppContext, input: HydratedGuildInput, cachedGuild: Guild) {
  if (input.kind === GuildSearchBy.Player) {
    // Remove this guild id from the player document, because the player is no longer in the guild
    await ctx.players.updateOne({ uuid: input.uuid }, { $unset: { guildId: "" } }).exec();
    return;
  }

  await deleteGuild(ctx, cachedGuild);
}

function scaleGexp(exp: number) {
  if (exp <= 200_000) return exp;
  if (exp <= 700_000) return (exp - 200_000) / 10 + 200_000;
  return Math.round((exp - 700_000) / 33 + 250_000);
}
