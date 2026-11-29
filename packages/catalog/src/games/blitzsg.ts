/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { BLITZSG_MODES, type BlitzSGModes } from "@statsify/schemas";
import { type ColorCode, type Game, selection } from "../catalog.js";
import { romanNumeral } from "@statsify/util";

const LEVEL_COLORS: ColorCode[] = [
  "§a",
  "§a",
  "§2",
  "§2",
  "§e",
  "§e",
  "§6",
  "§6",
  "§c",
  "§4",
];

const readPrestige = (kit: Record<string, unknown>) =>
  Number(kit.prestige ?? 0);

export const BLITZSG: Game<BlitzSGModes> = {
  key: "blitzsg",
  id: "BLITZSG",
  modes: BLITZSG_MODES,
  game: {
    coins: { color: "§6" },
    kit: selection("§e"),
  },
  shapes: [
    {
      modes: ["overall"],
      stats: {
        wins: { color: "§e" },
        kills: { color: "§a" },
        deaths: { color: "§c" },
        kdr: { color: "§6" },
      },
    },
    {
      modes: ["solo", "doubles"],
      stats: { wins: { color: "§e" }, kills: { color: "§a" } },
    },
    {
      modes: BLITZSG_MODES.getApiModes().filter((mode) => mode !== "overall"),
      stats: {
        wins: { color: "§a" },
        losses: { color: "§c" },
        wlr: { color: "§6" },
        kills: { color: "§a" },
        deaths: { color: "§c" },
        kdr: { color: "§6" },
        playtime: { color: "§e" },
        gamesPlayed: { color: "§b" },
        // A prestiged kit shows stars in place of its level numeral.
        level: {
          color: (level, kit) =>
            readPrestige(kit)
              ? "§6"
              : (LEVEL_COLORS[Number(level) - 1] ?? "§a"),
          format: (level, kit) => {
            const prestige = readPrestige(kit);
            const shown = prestige
              ? `§6${"✫".repeat(prestige)}`
              : romanNumeral(Number(level));
            return Number(level) === 10 ? `§l${shown}` : shown;
          },
        },
        exp: { color: "§b" },
        prestige: { color: "§6" },
      },
    },
  ],
};
