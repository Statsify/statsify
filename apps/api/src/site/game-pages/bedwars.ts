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
  // Core totals four modes, so it cannot be the most played mode.
  mostPlayed: { skip: ["core"] },
  lists: {
    challenges: shapeKeys(BEDWARS, "challenges")
      .filter((key) => key !== "totalChallenges" && key !== "uniqueChallenges")
      .map((key) => `challenges.${key}`),
  },
};
