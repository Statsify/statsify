/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type Game, type StatEntry, selection } from "../catalog.js";
import { SPEED_UHC_MODES, type SpeedUHCModes } from "@statsify/schemas";

export const SPEED_UHC_MASTERIES = SPEED_UHC_MODES.getApiModes().filter(
  (mode) => !["overall", "solo", "teams"].includes(mode),
);

const RECORD: Record<string, StatEntry> = {
  wins: { color: "§a" },
  losses: { color: "§c" },
  wlr: { color: "§6" },
  kills: { color: "§a" },
  deaths: { color: "§c" },
  kdr: { color: "§6" },
};

export const SPEED_UHC: Game<SpeedUHCModes> = {
  key: "speeduhc",
  id: "SPEED_UHC",
  modes: SPEED_UHC_MODES,
  game: {
    coins: { color: "§6" },
    score: { color: "§b" },
    title: { color: "§e" },
    activeMastery: { ...selection("§a"), label: "stats.mastery" },
  },
  shapes: [
    {
      modes: ["overall", "solo", "teams"],
      stats: { ...RECORD, assists: { color: "§e" } },
    },
    // The masteries store no assists.
    { modes: SPEED_UHC_MASTERIES, stats: RECORD },
  ],
};
