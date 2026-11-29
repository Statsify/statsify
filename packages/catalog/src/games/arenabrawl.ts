/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ARENA_BRAWL_MODES, type ArenaBrawlModes } from "@statsify/schemas";
import { type Game, type StatEntry, selection } from "../catalog.js";

const RECORD: Record<string, StatEntry> = {
  wins: { color: "§a" },
  losses: { color: "§c" },
  wlr: { color: "§6" },
  kills: { color: "§a" },
  deaths: { color: "§c" },
  kdr: { color: "§6" },
};

export const ARENA_BRAWL: Game<ArenaBrawlModes> = {
  key: "arenabrawl",
  id: "ARENA_BRAWL",
  modes: ARENA_BRAWL_MODES,
  game: {
    coins: { color: "§6" },
    tokens: { color: "§e" },
    keys: { color: "§b", label: "stats.magicalKeys" },
    magicalChests: { color: "§5" },
    rune: selection("§9"),
    offensive: selection("§c"),
    utility: selection("§e"),
    support: selection("§a"),
    ultimate: selection("§6"),
  },
  shapes: [
    // Overall does not store a combined winstreak.
    { modes: ["overall"], stats: RECORD },
    {
      modes: ["solo", "doubles", "fours"],
      stats: { ...RECORD, winstreak: { color: "§a" } },
    },
  ],
};
