/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { QUAKE_MODES, type QuakeModes } from "@statsify/schemas";
import type { Game } from "../catalog.js";

export const QUAKE: Game<QuakeModes> = {
  key: "quake",
  id: "QUAKE",
  modes: QUAKE_MODES,
  game: {
    coins: { color: "§6" },
    tokens: { color: "§e" },
    godlikes: { color: "§3" },
    // The trigger is stored in seconds and has no leaderboard formatter.
    trigger: { color: "§b", suffix: "s", trim: true },
    highestKillstreak: { color: "§4" },
  },
  shapes: [
    {
      modes: ["overall", "solo", "teams"],
      stats: {
        wins: { color: "§a" },
        kwr: { color: "§c" },
        killstreaks: { color: "§6" },
        shotsFired: { color: "§a" },
        headshots: { color: "§c" },
        quakeShotAccuracy: {
          color: "§6",
          label: "stats.shotAccuracy",
          suffix: "%",
        },
        kills: { color: "§a" },
        deaths: { color: "§c" },
        kdr: { color: "§6" },
        // Shot Accuracy uses kills since Hypixel's 2017 update.
        postUpdateKills: { color: "§a" },
      },
    },
  ],
};
