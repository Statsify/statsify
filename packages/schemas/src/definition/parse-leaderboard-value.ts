/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { Format } from "./format.ts";
import type { ObjectSchema } from "./s.ts";
import { getField } from "./fields.ts";
import { getNumberPrecision, parseNumber } from "@statsify/util";

const number: Omit<Format, "format"> = { parse: parseNumber, precision: getNumberPrecision };

export function parseLeaderboardValue(schema: ObjectSchema, path: string, input: string) {
  const field = getField(schema, path);

  if (!field) throw new Error(`${path} is not a field`);

  const { leaderboard } = field;
  const { parse, precision } = leaderboard.format ?? number;

  const value = parse(input.trim().toLowerCase());
  const step = precision?.(value) ?? 1;
  const isAscending = leaderboard.enabled && leaderboard.sort === "ASC";

  return isAscending || value % step !== 0 ? value : value + step - 1;
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  const { PlayerSchema } = await import("../player/definition.ts");

  suite("parseLeaderboardValue", () => {
    const wins = "stats.bedwars.overall.wins";
    const playtime = "stats.pit.playtime";

    it("should read a value in its field's format", () => {
      expect(parseLeaderboardValue(PlayerSchema, wins, " 1.5K ")).toBe(1500);
      expect(parseLeaderboardValue(PlayerSchema, "stats.parkour.BEDWARS", "1:23.45")).toBe(83_450);
      expect(parseLeaderboardValue(PlayerSchema, "stats.bedwars.exp", "500✫")).toBe(2_435_499);
    });

    it("should return the highest value a card prints that way", () => {
      expect(parseLeaderboardValue(PlayerSchema, wins, "1.23M")).toBe(1_239_999);
      expect(parseLeaderboardValue(PlayerSchema, wins, "1.15M")).toBe(1_159_999);
      expect(parseLeaderboardValue(PlayerSchema, wins, "2B")).toBe(2_009_999_999);
      expect(parseLeaderboardValue(PlayerSchema, playtime, "5D, 3H")).toBe(446_399_999);
      expect(parseLeaderboardValue(PlayerSchema, playtime, "1h, 5s")).toBe(3_605_999);
    });

    it("should keep a value more exact than a card prints", () => {
      expect(parseLeaderboardValue(PlayerSchema, wins, "1,234,567")).toBe(1_234_567);
      expect(parseLeaderboardValue(PlayerSchema, wins, "999,999")).toBe(999_999);
      expect(parseLeaderboardValue(PlayerSchema, playtime, "5d 3h 20m")).toBe(444_000_000);
      expect(parseLeaderboardValue(PlayerSchema, playtime, "2 hours")).toBe(7_200_000);
    });

    it("should return the lowest value on a leaderboard sorted upwards", () => {
      expect(parseLeaderboardValue(PlayerSchema, "stats.parkour.BEDWARS", "1m, 23s")).toBe(83_000);
    });

    it("should return NaN past the max level", () => {
      expect(parseLeaderboardValue(PlayerSchema, "stats.skywars.exp", "20000")).toBeNaN();
    });
  });
}
