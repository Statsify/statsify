/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { getLeaderboardFields } from "@statsify/schemas";
import { z } from "zod";
import type { Constructor } from "@statsify/util";

export const leaderboardField = (constructor: Constructor<unknown>) =>
  z.enum(
    getLeaderboardFields(constructor).map(([key]) => key),
    {
      error: (issue) =>
        issue.input === undefined
          ? "Required"
          : `unknown leaderboard field: ${JSON.stringify(issue.input)}`,
    }
  );

export const leaderboardFields = (constructor: Constructor<unknown>) =>
  z
    .array(leaderboardField(constructor))
    .refine((fields) => new Set(fields).size === fields.length, "duplicate leaderboard field");
