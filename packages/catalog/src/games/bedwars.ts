/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  BEDWARS_MODES,
  BedWarsModeChallenges,
  type BedWarsModes,
  scanMetadata,
} from "@statsify/schemas";
import { type Game, type StatEntry, doneColor } from "../catalog.js";
import { prettify } from "@statsify/util";

const CHALLENGES: Record<string, StatEntry> = {
  totalChallenges: { color: "§6", name: "Total Completions" },
  uniqueChallenges: { color: "§e", name: "Unique Completions" },
  ...Object.fromEntries(
    scanMetadata(BedWarsModeChallenges)
      .filter(
        ([key]) => key !== "totalChallenges" && key !== "uniqueChallenges",
      )
      .map(([key, { leaderboard }]): [string, StatEntry] => [
        key,
        { color: doneColor, name: leaderboard.fieldName ?? prettify(key) },
      ]),
  ),
};

const PRACTICE_MODE: Record<string, StatEntry> = {
  successes: { color: "§a" },
  fails: { color: "§c", glossary: "practiceFails" },
  successRate: { color: "§6", suffix: "%" },
};

const PRACTICE: Record<string, StatEntry> = {
  ...Object.fromEntries(
    ["overall", "bridging", "fireballJumping", "mlg", "pearlClutching"].flatMap(
      (mode) =>
        Object.entries(PRACTICE_MODE).map(([key, entry]) => [
          `${mode}.${key}`,
          entry,
        ]),
    ),
  ),
  blocksPlaced: { color: "§e" },
  ...Object.fromEntries(
    ["Short", "Medium", "Long"].flatMap((length): [string, StatEntry][] => [
      [`bridgingRecords.straight${length}`, { color: "§e", unset: "§7N/A" }],
      [`bridgingRecords.diagonal${length}`, { color: "§d", unset: "§7N/A" }],
    ]),
  ),
};

export const BEDWARS: Game<BedWarsModes> = {
  key: "bedwars",
  id: "BEDWARS",
  modes: BEDWARS_MODES,
  game: {
    // The level's leaderboard ranks EXP instead of the formatted level.
    exp: { color: "§b", glossary: "level" },
    tokens: { color: "§2" },
    "slumber.tickets": {
      color: "§b",
      label: "stats.slumberTickets",
      of: "slumber.wallet",
    },
    "slumber.totalTickets": { color: "§d", label: "stats.totalSlumberTickets" },
  },
  shapes: [
    {
      modes: BEDWARS_MODES.getApiModes().filter(
        (mode) => mode !== "challenges" && mode !== "practice",
      ),
      stats: {
        wins: { color: "§a" },
        losses: { color: "§c" },
        wlr: { color: "§6" },
        finalKills: { color: "§a" },
        finalDeaths: { color: "§c" },
        fkdr: { color: "§6" },
        kills: { color: "§a" },
        deaths: { color: "§c" },
        kdr: { color: "§6" },
        bedsBroken: { color: "§a" },
        bedsLost: { color: "§c" },
        bblr: { color: "§6" },
        winstreak: { color: "§a" },
        gamesPlayed: { color: "§e" },
        "itemsCollected.iron": { color: "§7", label: "stats.iron" },
        "itemsCollected.gold": { color: "§6", label: "stats.gold" },
        "itemsCollected.diamond": { color: "§b", label: "stats.diamonds" },
        "itemsCollected.emerald": { color: "§2", label: "stats.emeralds" },
      },
    },
    { modes: ["challenges"], stats: CHALLENGES },
    { modes: ["practice"], stats: PRACTICE },
  ],
};
