/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Guild } from "@statsify/schemas";
import { flatten } from "@statsify/util";
import { authed } from "../orpc.ts";
import type {
  AdditionalStatsResolver,
  ItemInputIdResolver,
  LeaderboardAdditionalStats,
} from "../leaderboards/service.ts";
import {
  type HypixelUnavailableError,
  type GuildInput,
  type GuildNotFoundError,
  CacheLevel,
  type PlayerNotInGuildError,
  type PlayerNotFoundError,
} from "@statsify/contract";
import { leaderboardHandlers } from "../leaderboards/router.ts";
import { getGuild } from "./service.ts";

const additionalGuildStatsResolver: AdditionalStatsResolver = async (ctx, ids, fields) => {
  const selector = fields.reduce(
    (acc, key) => {
      acc[key] = true;
      return acc;
    },
    {} as Record<string, boolean>
  );

  selector.id = true;
  selector.nameFormatted = true;

  const guilds = await ctx.guilds
    .find({ id: { $in: ids } })
    .select(selector)
    .lean()
    .exec();

  return new Map(
    guilds.map((guild) => {
      const additionalStats = flatten(guild) as LeaderboardAdditionalStats;
      additionalStats.name = additionalStats.nameFormatted;

      return [guild.id, additionalStats];
    })
  );
};

export const guildIdResolver: ItemInputIdResolver<
  GuildInput,
  GuildNotFoundError | PlayerNotFoundError | PlayerNotInGuildError | HypixelUnavailableError
> = async (ctx, input) => {
  const guildResult = await getGuild(ctx, input, CacheLevel.CacheOnly);
  return guildResult.map((guild) => guild.id);
};

const handlers = leaderboardHandlers({
  constructor: Guild,
  additionalStatsResolver: additionalGuildStatsResolver,
  itemInputIdResolver: guildIdResolver,
});

export const guildLeaderboardsRouter = authed.leaderboards.guilds.router({
  get: authed.leaderboards.guilds.get.handler(handlers.get),
});
