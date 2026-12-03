/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type Game, selection } from "../catalog.js";
import { SMASH_HEROES_MODES, type SmashHeroesModes } from "@statsify/schemas";

export const SMASH_HEROES: Game<SmashHeroesModes> = {
  key: "smashheroes",
  id: "SMASH_HEROES",
  modes: SMASH_HEROES_MODES,
  game: {
    coins: { color: "§6" },
    // The level has neither progression nor a leaderboard.
    levelFormatted: { color: "§b", label: "stats.level" },
    kit: { ...selection("§d"), label: "stats.class" },
  },
  shapes: [
    {
      modes: SMASH_HEROES_MODES.getApiModes(),
      stats: {
        wins: { color: "§a" },
        losses: { color: "§c" },
        wlr: { color: "§6" },
        kills: { color: "§a" },
        deaths: { color: "§c" },
        kdr: { color: "§6" },
      },
    },
  ],
};
