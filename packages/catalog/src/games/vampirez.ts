/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { Game, StatEntry } from "../catalog.js";
import { VAMPIREZ_MODES, type VampireZModes } from "@statsify/schemas";

// Each life's kills are labeled for the opposing side.
const life = (kills: string): Record<string, StatEntry> => ({
  wins: { color: "§e" },
  kills: { color: "§a", label: kills },
  deaths: { color: "§c" },
  kdr: { color: "§6" },
});

export const VAMPIREZ: Game<VampireZModes> = {
  key: "vampirez",
  id: "VAMPIREZ",
  modes: VAMPIREZ_MODES,
  game: {
    coins: { color: "§6" },
    tokens: { color: "§e" },
    overallWins: { color: "§a" },
    zombieKills: { color: "§2" },
    mostVampireKills: { color: "§c" },
  },
  shapes: [
    { modes: ["human"], stats: life("stats.vampires-killed") },
    { modes: ["vampire"], stats: life("stats.humans-killed") },
  ],
};
