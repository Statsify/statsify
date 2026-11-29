/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { FormattedGame, type GameId } from "@statsify/schemas";
import { removeFormatting } from "@statsify/util";

// The bot joins these names ("MegaWalls"), and the site spaces them like "Arena
// Brawl".
const SPACED_GAMES: Partial<Record<GameId, string>> = {
  BLITZSG: "§2Blitz §6SG§f",
  MEGAWALLS: "§7Mega Walls§f",
  SPEED_UHC: "§bSpeed §6UHC§f",
  WOOLGAMES: "§cWool §9Games§f",
};

const SPACED_NAMES: [joined: string, spaced: string][] = [
  ...Object.entries(SPACED_GAMES).flatMap(
    ([game, spaced]): [string, string][] => [
      [FormattedGame[game as GameId], spaced],
      [
        removeFormatting(FormattedGame[game as GameId]),
        removeFormatting(spaced),
      ],
    ],
  ),
  ["WoolWars", "Wool Wars"],
  ["SheepWars", "Sheep Wars"],
];

// The bot's cards keep their joined spelling, so a player's name never goes
// through this.
export const spaceJoinedNames = (name: string): string =>
  SPACED_NAMES.reduce(
    (spelled, [joined, spaced]) => spelled.replaceAll(joined, spaced),
    name,
  );

export const gameName = (game: GameId): string =>
  SPACED_GAMES[game] ?? FormattedGame[game];

if (import.meta.vitest) {
  const { describe, expect, it } = import.meta.vitest;

  describe("spaceJoinedNames", () => {
    it("spaces the joined game and mode names, colored or not, and nothing else", () => {
      expect(spaceJoinedNames("§cWool§9Games§f")).toBe("§cWool §9Games§f");
      expect(spaceJoinedNames("§7MegaWalls§f Challenges - Wither")).toBe(
        "§7Mega Walls§f Challenges - Wither",
      );
      expect(spaceJoinedNames("Duels - BlitzSG Wins")).toBe(
        "Duels - Blitz SG Wins",
      );
      expect(spaceJoinedNames("BedWars, SkyWars, SpeedWalls")).toBe(
        "BedWars, SkyWars, SpeedWalls",
      );
      expect(spaceJoinedNames("Woolgamesfan")).toBe("Woolgamesfan");
    });

    it("should keep each spaced game in FormattedGame's colors", () => {
      for (const [game, spaced] of Object.entries(SPACED_GAMES)) {
        expect(spaced.replace(" ", "")).toBe(FormattedGame[game as GameId]);
      }
    });
  });
}
