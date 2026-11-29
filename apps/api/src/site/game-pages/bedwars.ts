/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { BEDWARS, shapeKeys } from "@statsify/catalog";
import type { PageEntry } from "./layout.js";

export const BEDWARS_PAGE: PageEntry = {
  game: BEDWARS,
  modes: BEDWARS.modes
    .getApiModes()
    .map((key) => (key === "challenges" ? { key, session: false } : { key })),
  // Core adds up Solo, Doubles, Threes and Fours, so it never counts as the
  // mode played most.
  mostPlayed: { skip: ["core"] },
  // Its two totals go beside the nametag, not in the list.
  lists: {
    challenges: shapeKeys(BEDWARS, "challenges")
      .filter((key) => key !== "totalChallenges" && key !== "uniqueChallenges")
      .map((key) => `challenges.${key}`),
  },
};
