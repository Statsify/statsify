/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { openapi } from "@orpc/openapi";
import { authed, AuthRole } from "../auth.ts";
import { z } from "zod";
import { leaderboardField, leaderboardFields } from "../inputs.ts";
import { Player } from "@statsify/schemas";
import { type } from "@orpc/contract";
import type { Constructor } from "@statsify/util";

export type LeaderboardItem = {
  id: string;
  fields: number[];
  name: string;
  position: number;
  highlight?: boolean;
};

export type PostLeaderboardResponse = {
  fields: string[];
  data: LeaderboardItem[];
  page: number;
  name: string;
};

export type LeaderboardResponse = Omit<PostLeaderboardResponse, "fields"> & {
  fields: (string | undefined)[];
};

const LeaderboardFilters = z.union([
  // TODO: make these validate based off the specific leaderboard field so it doesn't go past the field's leaderboard limit
  z.object({ page: z.coerce.number().int().min(0).default(0) }),
  z.object({ position: z.coerce.number().int().min(0) }),
  // z.object({ player: PlayerInput.shape.player.nullish() }),
]);

export function leaderboards<T, Path extends `/${string}`>(
  constructor: Constructor<T>,
  path: Path
) {
  return {
    get: authed({ weight: 3, role: AuthRole.MEMBER })
      .meta(openapi({ method: "GET", path: `/leaderboards/${path}/{field}` }))
      .input(
        z.object({
          params: z.object({ field: leaderboardField(constructor) }),
          query: LeaderboardFilters,
        })
      )
      .output(type<LeaderboardResponse>()),
  };
}

export type Ranking = {
  field: string;
  name: string;
  value: number | string;
  rank: number;
};

// TODO: add support for taking custom input and passing constructor
export function rankings<Path extends `/${string}`>(path: Path) {
  return authed({ weight: 5, role: AuthRole.MEMBER })
    .meta(openapi({ method: "QUERY", path }))
    .input(
      z.object({
        body: z.object({ fields: leaderboardFields(Player) }),
        query: LeaderboardFilters,
      })
    )
    .output(type<Ranking[]>());
}
