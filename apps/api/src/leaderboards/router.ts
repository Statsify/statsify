/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { Constructor } from "@statsify/util";
import type { AppContext } from "../orpc.ts";
import {
  getLeaderboard,
  getLeaderboardRankings,
  type AdditionalStatsResolver,
  type ItemInputIdResolver,
} from "../leaderboards/service.ts";
import { getOrThrow } from "../result.ts";
import type { LeaderboardFilter, Ranking } from "@statsify/contract";
import { ok, safeTry } from "neverthrow";

type LeaderboardRouterOptions<T, ItemInput, E> = {
  constructor: Constructor<T>;
  additionalStatsResolver: AdditionalStatsResolver;
  itemInputIdResolver: ItemInputIdResolver<ItemInput, E>;
};

export function leaderboardHandlers<T, ItemInput, E>({
  constructor,
  additionalStatsResolver,
  itemInputIdResolver: itemInputRankResolver,
}: LeaderboardRouterOptions<T, ItemInput, E>) {
  return {
    get: async ({
      input: { params, query },
      context,
    }: {
      input: { params: { field: string }; query: LeaderboardFilter<ItemInput> };
      context: AppContext;
    }) => {
      const leaderboard = await getLeaderboard(context, {
        constructor,
        field: params.field,
        filter: query,
        additionalStatsResolver,
        itemInputIdResolver: itemInputRankResolver,
      });

      return getOrThrow(leaderboard);
    },
  };
}

type RankingHandlerOptions<T, Params, E> = {
  constructor: Constructor<T>;
  itemInputIdResolver: ItemInputIdResolver<Params, E>;
};

type RankingsHandler<Params> = (options: {
  input: { params: Params; body: { fields: string[] } };
  context: AppContext;
}) => Promise<Ranking[]>;

export function rankingsHandler<T, Params, E>({
  constructor,
  itemInputIdResolver,
}: RankingHandlerOptions<T, Params, E>): RankingsHandler<Params> {
  return async ({ input: { params, body }, context }) => {
    const result = await safeTry(async function* () {
      const id = yield* await itemInputIdResolver(context, params);
      const rankings = await getLeaderboardRankings(context, {
        constructor,
        fields: body.fields,
        id,
      });

      return ok(rankings);
    });

    return getOrThrow(result);
  };
}
