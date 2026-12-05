/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PARKOUR } from "@statsify/catalog";
import type { PageEntry } from "./layout.js";

export const PARKOUR_PAGE: PageEntry = {
  game: PARKOUR,
  modes: PARKOUR.modes.getApiModes().map((key) => ({ key, session: false })),
  lists: { lobbies: Object.keys(PARKOUR.game) },
};
