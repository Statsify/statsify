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
  // Every kit in the registry's order, so a kit's place doesn't move from
  // player to player.
  selected: ({ blitzsg }) =>
    blitzsg.kit.toLowerCase().replaceAll(/[^a-z]/g, ""),
  // Two words in Hypixel's own stat keys ("shadow knight", "hype train"), one
  // in the registry's.
  modeNames: { shadowknight: "Shadow Knight", hypetrain: "Hype Train" },
  mostPlayed: {},
};
