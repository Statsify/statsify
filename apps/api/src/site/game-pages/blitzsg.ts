/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { BLITZSG } from "@statsify/catalog";
import type { PageEntry } from "./layout.js";

export const BLITZSG_PAGE: PageEntry = {
  game: BLITZSG,
  selected: ({ blitzsg }) =>
    blitzsg.kit.toLowerCase().replaceAll(/[^a-z]/g, ""),
  // Hypixel's kit keys keep the spaces in Shadow Knight and Hype Train.
  modeNames: { shadowknight: "Shadow Knight", hypetrain: "Hype Train" },
  mostPlayed: {},
};
