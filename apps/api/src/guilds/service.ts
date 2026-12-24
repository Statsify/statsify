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
import { getPlayer } from "../players/service.ts";
import { Logger } from "@statsify/logger";
import { addLeaderboards } from "../leaderboards/leaderboard.service.ts";
import { err, ok, safeTry, type Result } from "neverthrow";

export async function getGuild(
  ctx: AppContext,
  input: GuildInput,
  cache: CacheLevel
): Promise<
  Result<
    Guild,
    PlayerNotFoundError | PlayerNotInGuildError | HypixelUnavailableError | GuildNotFoundError
  >
> {
  return safeTry(async function* () {
    const hydratedInput = yield* await hydrateGuildInput(ctx, input);
    let cachedGuild = await getCachedGuild(ctx, hydratedInput);

    if (cachedGuild && shouldCache(cachedGuild.expiresAt, cache)) {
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

    const memberMap = Object.fromEntries(
      (cachedGuild?.members ?? []).map((member) => [member.uuid, member])
    );

    const guildExpHistory: Record<string, number> = {};
    const requireGuildId: string[] = [];

    const fetchMembers = guild.members.map(async (member) => {
      const cacheMember = memberMap[member.uuid];

      await getMemberName(ctx, member, cacheMember);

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

    await ctx.players
      .updateMany({ uuid: { $in: requireGuildId } }, { guildId: guild.id })
      .lean()
      .exec();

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

    // Cache guilds responses for 10 minutes
    guild.expiresAt = Date.now() + 600_000;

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

const logger = new Logger("GuildLogger");

async function getMemberName(ctx: AppContext, member: GuildMember, cachedMember?: GuildMember) {
  if (cachedMember && Date.now() < cachedMember.expiresAt) {
    member.displayName = cachedMember.displayName;
    member.username = cachedMember.username;
    member.expiresAt = cachedMember.expiresAt;
    member.guildId = cachedMember.guildId;
    return;
  }

  const playerResult = await getPlayer(
    ctx,
    { kind: PlayerSearchBy.Id, id: member.uuid },
    CacheLevel.CacheOnly,
    {
      username: true,
      displayName: true,
      guildId: true,
    }
  );

  if (playerResult.isOk()) {
    const player = playerResult.value;
    member.username = player.username;
    member.displayName = player.displayName;
    member.guildId = player.guildId;

    // Cache names for a day
    member.expiresAt = Date.now() + 86_400_000;
    return;
  }

  if (!member.username) {
    logger.error(`Could not get username data for: ${member.uuid}`);

    member.username = `ERROR ${member.uuid}`;
    member.displayName = member.username;

    // Try again in 10 minutes
    member.expiresAt = Date.now() + 600_000;
  }
}

function scaleGexp(exp: number) {
  if (exp <= 200_000) return exp;
  if (exp <= 700_000) return (exp - 200_000) / 10 + 200_000;
  return Math.round((exp - 700_000) / 33 + 250_000);
}
