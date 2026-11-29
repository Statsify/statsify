/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type PageEntry, selectedMode, submodeOptions } from "./layout.js";
import { WOOL_GAMES, WOOL_WARS_CLASSES } from "@statsify/catalog";

export const WOOL_GAMES_PAGE: PageEntry = {
  game: WOOL_GAMES,
  modes: WOOL_GAMES.modes.getModes().map(({ api, submodes }) =>
    api === "woolwars"
      ? {
          key: api,
          submodes: submodeOptions(submodes),
          // A player who never chose a class can have an unset or 'none' value.
          selected: ({ woolgames }) =>
            selectedMode(
              WOOL_GAMES,
              woolgames.woolwars.class ?? "",
              WOOL_WARS_CLASSES,
            ),
        }
      : { key: api },
  ),
  // Capture The Wool stores wins and losses but no games played.
  mostPlayed: {
    by: "winsLosses",
    place: (mode) => (mode === "woolwars" ? "woolwars.overall" : mode),
  },
};
