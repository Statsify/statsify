/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type PageEntry, selectedMode } from "./layout.js";
import { SMASH_HEROES } from "@statsify/catalog";

const CLASSES = SMASH_HEROES.modes
  .getApiModes()
  .filter((mode) => !["overall", "solo", "doubles", "teams"].includes(mode));

export const SMASH_HEROES_PAGE: PageEntry = {
  game: SMASH_HEROES,
  // Hypixel stores Sgt. Shield as the selected class's name.
  selected: ({ smashheroes: { kit } }) =>
    selectedMode(SMASH_HEROES, kit === "Sgt. Shield" ? "sergeantShield" : kit),
  // Class totals overlap the Solo, Doubles and Teams totals.
  mostPlayed: { among: CLASSES },
};
