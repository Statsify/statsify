/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type PageEntry, selectedMode } from "./layout.js";
import { SPEED_UHC, SPEED_UHC_MASTERIES } from "@statsify/catalog";

export const SPEED_UHC_PAGE: PageEntry = {
  game: SPEED_UHC,
  selected: ({ speeduhc }) => selectedMode(SPEED_UHC, speeduhc.activeMastery),
  // A mastery's games are Solo's and Teams' too, so the masteries compete among
  // themselves.
  mostPlayed: { among: SPEED_UHC_MASTERIES },
};
