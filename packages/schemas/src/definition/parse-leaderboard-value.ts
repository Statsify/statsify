/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { ObjectSchema } from "./s.ts";
import { getField } from "./fields.ts";
import { parseNumber } from "@statsify/util";

export function parseLeaderboardValue(schema: ObjectSchema, path: string, input: string) {
  const field = getField(schema, path);

  if (!field) throw new Error(`${path} is not a field`);

  const { parse = parseNumber } = field.leaderboard.format ?? {};

  return parse(input.trim().toLowerCase());
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  const { PlayerSchema } = await import("../player/definition.ts");

  suite("parseLeaderboardValue", () => {
    it("should read a value in its field's format", () => {
      expect(parseLeaderboardValue(PlayerSchema, "stats.bedwars.overall.wins", " 1.5K ")).toBe(
        1500
      );
      expect(parseLeaderboardValue(PlayerSchema, "stats.parkour.BEDWARS", "1:23.45")).toBe(83_450);
      expect(parseLeaderboardValue(PlayerSchema, "stats.pit.playtime", "5D, 3H")).toBe(442_800_000);
      expect(parseLeaderboardValue(PlayerSchema, "stats.bedwars.exp", "500✫")).toBe(2_435_499);
    });

    it("should return NaN past the max level", () => {
      expect(parseLeaderboardValue(PlayerSchema, "stats.skywars.exp", "20000")).toBeNaN();
    });
  });
}
