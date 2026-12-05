/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type ObjectSchema, getLeaderboardFields } from "@statsify/schemas";
import { z } from "zod";

export const leaderboardField = (schema: ObjectSchema) =>
  z.enum(
    getLeaderboardFields(schema).map(({ path }) => path),
    {
      error: (issue) =>
        issue.input === undefined
          ? "Required"
          : `unknown leaderboard field: ${JSON.stringify(issue.input)}`,
    }
  );

export const leaderboardFields = (schema: ObjectSchema) =>
  z
    .array(leaderboardField(schema))
    .refine((fields) => new Set(fields).size === fields.length, "duplicate leaderboard field");
