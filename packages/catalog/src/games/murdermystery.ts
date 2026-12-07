/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { Game, StatEntry } from "../catalog.js";
import {
  MURDER_MYSTERY_MODES,
  type MurderMysteryModes,
} from "@statsify/schemas";

const BASE: Record<string, StatEntry> = {
  wins: { color: "§a" },
  gamesPlayed: { color: "§b" },
  kills: { color: "§a" },
  deaths: { color: "§c" },
  kdr: { color: "§6" },
  bowKills: { color: "§6" },
  goldPickedUp: { color: "§6" },
};

const STANDARD: Record<string, StatEntry> = {
  ...BASE,
  murdererWins: { color: "§c" },
  detectiveWins: { color: "§b" },
  killsAsMurderer: { color: "§4" },
  thrownKnifeKills: { color: "§a" },
  trapKills: { color: "§c" },
  heroKills: { color: "§e" },
  suicides: { color: "§4" },
};

export const MURDER_MYSTERY: Game<MurderMysteryModes> = {
  key: "murdermystery",
  id: "MURDER_MYSTERY",
  modes: MURDER_MYSTERY_MODES,
  game: {
    tokens: { color: "§2" },
    prefix: { color: "§7" },
    // The knife has no leaderboard.
    "knife.name": { color: "§a" },
  },
  shapes: [
    { modes: ["overall"], stats: { ...STANDARD, heroWins: { color: "§e" } } },
    {
      modes: ["classic", "doubleUp"],
      stats: {
        ...STANDARD,
        fastestMurdererWin: { color: "§c", unset: "N/A" },
        fastestDetectiveWin: { color: "§b", unset: "N/A" },
      },
    },
    {
      modes: ["assassins"],
      stats: {
        ...BASE,
        wins: { color: "§e" },
        thrownKnifeKills: { color: "§a" },
        trapKills: { color: "§c" },
        knifeKills: { color: "§a" },
      },
    },
    {
      modes: ["infection"],
      stats: {
        ...BASE,
        lastAliveGames: { color: "§b" },
        killsAsInfected: { color: "§2" },
        killsAsSurvivor: { color: "§6" },
        alphaWins: { color: "§c" },
        killsAsAlpha: { color: "§4" },
      },
    },
  ],
};
