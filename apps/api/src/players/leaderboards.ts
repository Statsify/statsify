/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Player } from "@statsify/schemas";
import { flatten } from "@statsify/util";
import { authed } from "../orpc.ts";
import type {
  AdditionalStatsResolver,
  ItemInputIdResolver,
  LeaderboardAdditionalStats,
} from "../leaderboards/service.ts";
import {
  CacheLevel,
  type HypixelUnavailableError,
  type PlayerInput,
  type PlayerNotFoundError,
} from "@statsify/contract";
import { leaderboardHandlers } from "../leaderboards/router.ts";
import { getPlayer } from "./service.ts";

const additionalPlayerStatsResolver: AdditionalStatsResolver = async (ctx, ids, fields) => {
  const selector = fields.reduce(
    (acc, key) => {
      acc[key] = true;
      return acc;
    },
    {} as Record<string, boolean>
  );

  selector.displayName = true;
  selector.uuid = true;

  const players = await ctx.players
    .find({ uuid: { $in: ids } })
    .select(selector)
    .lean()
    .exec();

  return new Map(
    players.map((player) => {
      const additionalStats = flatten(player) as LeaderboardAdditionalStats;
      additionalStats.name = additionalStats.displayName;
      return [player.uuid, additionalStats];
    })
  );
};

export const playerIdResolver: ItemInputIdResolver<
  PlayerInput,
  PlayerNotFoundError | HypixelUnavailableError
> = async (ctx, input) => {
  const playerResult = await getPlayer(ctx, input, CacheLevel.CacheOnly, {
    uuid: true,
  });

  return playerResult.map((player) => player.uuid);
};

const handlers = leaderboardHandlers({
  constructor: Player,
  additionalStatsResolver: additionalPlayerStatsResolver,
  itemInputIdResolver: playerIdResolver,
});

export const playerLeaderboardsRouter = authed.leaderboards.players.router({
  get: authed.leaderboards.players.get.handler(handlers.get),
});
