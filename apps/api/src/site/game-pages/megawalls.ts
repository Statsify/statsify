/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type PageEntry, selectedMode } from "./layout.js";
import { MEGAWALLS } from "@statsify/catalog";

export const MEGAWALLS_PAGE: PageEntry = {
  game: MEGAWALLS,
  selected: ({ megawalls }) => selectedMode(MEGAWALLS, megawalls.class),
  mostPlayed: {},
};
