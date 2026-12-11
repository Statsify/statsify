/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type Constructor, parseNumber } from "@statsify/util";
import { getLeaderboardField } from "./leaderboard-scanner.js";

/**
 * @returns The score a search like `500✫` sorts at, or NaN if unreadable
 */
export function parseLeaderboardValue(constructor: Constructor, key: string, input: string) {
  const { parser = parseNumber } = getLeaderboardField(constructor, key);
  return parser(input.trim().toLowerCase());
}

if (import.meta.vitest) {
  const { it, expect } = import.meta.vitest;

  const { Player } = await import("#player");

  it("parses numbers, times and levels", () => {
    expect(parseLeaderboardValue(Player, "stats.bedwars.overall.wins", "1.5k")).toBe(1500);
    expect(parseLeaderboardValue(Player, "stats.bedwars.overall.wins", "10 k")).toBe(10_000);
    expect(parseLeaderboardValue(Player, "stats.bedwars.overall.wins", "2.01k")).toBe(2010);
    expect(parseLeaderboardValue(Player, "stats.bedwars.overall.wins", "4.02k")).toBe(4020);
    expect(parseLeaderboardValue(Player, "stats.bedwars.overall.wins", "wins")).toBeNaN();
    expect(parseLeaderboardValue(Player, "stats.bedwars.overall.wins", "1e5")).toBeNaN();
    expect(parseLeaderboardValue(Player, "stats.bedwars.overall.wins", "10abc")).toBeNaN();
    expect(parseLeaderboardValue(Player, "stats.parkour.BEDWARS", "1:23.45")).toBe(83_450);
    expect(parseLeaderboardValue(Player, "stats.parkour.BEDWARS", "1:23s")).toBeNaN();
    expect(parseLeaderboardValue(Player, "stats.pit.playtime", "5d, 3h")).toBe(442_800_000);
    expect(parseLeaderboardValue(Player, "stats.pit.playtime", "1h30")).toBeNaN();
    expect(parseLeaderboardValue(Player, "stats.pit.playtime", " ")).toBeNaN();
    expect(parseLeaderboardValue(Player, "stats.bedwars.exp", "500✫")).toBe(2_435_000);
    expect(parseLeaderboardValue(Player, "stats.skywars.exp", "20000")).toBeNaN();
  });

  it("reads time units by name", () => {
    const playtime = "stats.pit.playtime";

    expect(parseLeaderboardValue(Player, playtime, "2 hours")).toBe(7_200_000);
    expect(parseLeaderboardValue(Player, playtime, "5min")).toBe(300_000);
    expect(parseLeaderboardValue(Player, playtime, "100 milliseconds")).toBe(100);
    expect(parseLeaderboardValue(Player, playtime, "1 Hour 30 Minutes")).toBe(5_400_000);
    expect(parseLeaderboardValue(Player, playtime, "1hr")).toBe(3_600_000);
    expect(parseLeaderboardValue(Player, playtime, "5 parsecs")).toBeNaN();
  });

  it("reads numbers the way every locale prints them", () => {
    const wins = "stats.bedwars.overall.wins";
    const fkdr = "stats.bedwars.overall.fkdr";

    expect(parseLeaderboardValue(Player, wins, "10,000")).toBe(10_000);
    expect(parseLeaderboardValue(Player, wins, "10.000")).toBe(10_000);
    expect(parseLeaderboardValue(Player, wins, "10 000")).toBe(10_000);
    expect(parseLeaderboardValue(Player, wins, "1.234.567")).toBe(1_234_567);
    expect(parseLeaderboardValue(Player, wins, "1,50M")).toBe(1_500_000);
    expect(parseLeaderboardValue(Player, wins, "1.234m")).toBe(1_234_000);
    expect(parseLeaderboardValue(Player, wins, "1,500k")).toBe(1500);
    expect(parseLeaderboardValue(Player, fkdr, "2,50")).toBe(2.5);
    expect(parseLeaderboardValue(Player, fkdr, "0.125")).toBe(0.125);
    expect(parseLeaderboardValue(Player, fkdr, "0,125")).toBe(0.125);
    expect(parseLeaderboardValue(Player, fkdr, "1.234,5")).toBe(1234.5);
    expect(parseLeaderboardValue(Player, fkdr, "1,234.5")).toBe(1234.5);

    const parkour = "stats.parkour.BEDWARS";

    expect(parseLeaderboardValue(Player, parkour, "1:23,45")).toBe(83_450);
    expect(parseLeaderboardValue(Player, parkour, "1:23,450")).toBe(83_450);
    expect(parseLeaderboardValue(Player, parkour, "83.450s")).toBe(83_450);
    expect(parseLeaderboardValue(Player, parkour, "83,450s")).toBe(83_450_000);
    expect(parseLeaderboardValue(Player, parkour, "0,125s")).toBe(125);
    expect(parseLeaderboardValue(Player, "stats.pit.playtime", "1,500h")).toBe(5_400_000_000);
  });
}
