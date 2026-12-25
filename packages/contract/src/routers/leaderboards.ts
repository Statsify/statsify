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
import { leaderboardField, leaderboardFields, LeaderboardFilterSchema } from "../inputs.ts";
import { type, type ErrorMap } from "@orpc/contract";
import type { Constructor } from "@statsify/util";
import { LeaderboardItemUnranked } from "../errors.ts";

export type LeaderboardItem = {
  id: string;
  fields: number[];
  name: string;
  position: number;
  highlight?: boolean;
};

export type Leaderboard = {
  name: string;
  fields: string[];
  page: number;
  data: LeaderboardItem[];
};

export function leaderboards<T, Path extends `/${string}`, ItemInput, Errors extends ErrorMap>(
  constructor: Constructor<T>,
  path: Path,
  filterSchema: ReturnType<typeof LeaderboardFilterSchema<ItemInput>>,
  errors: Errors
) {
  return {
    get: authed({ weight: 3, role: AuthRole.MEMBER })
      .meta(openapi({ method: "GET", path: `/leaderboards${path}/{field}` }))
      .input(
        z.object({
          params: z.object({ field: leaderboardField(constructor) }),
          query: filterSchema,
        })
      )
      .output(type<Leaderboard>())
      .errors({
        [LeaderboardItemUnranked.code]: LeaderboardItemUnranked,
        ...errors,
      }),
  };
}

export type Ranking = {
  field: string;
  name: string;
  value: number | string;
  rank: number;
};

export function rankings<T, Path extends `/${string}`, ItemInput, Errors extends ErrorMap>(
  constructor: Constructor<T>,
  path: Path,
  paramsSchema: z.ZodType<ItemInput>,
  errors: Errors
) {
  return authed({ weight: 5, role: AuthRole.MEMBER })
    .meta(openapi({ method: "QUERY", path }))
    .input(
      z.object({
        body: z.object({ fields: leaderboardFields(constructor) }),
        params: paramsSchema,
      })
    )
    .output(type<Ranking[]>())
    .errors(errors);
}
