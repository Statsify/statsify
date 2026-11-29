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
  // Wool Wars' classes are submodes, Overall first, the player's own marked.
  modes: WOOL_GAMES.modes.getModes().map(({ api, submodes }) =>
    api === "woolwars"
      ? {
          key: api,
          submodes: submodeOptions(submodes),
          // Unset before the player is first saved, for one who never picked a
          // class (saved, it reads "none").
          selected: ({ woolgames }) =>
            selectedMode(
              WOOL_GAMES,
              woolgames.woolwars.class ?? "",
              WOOL_WARS_CLASSES,
            ),
        }
      : { key: api },
  ),
  // By wins and losses, which every mode stores (Capture The Wool stores no
  // games played); Wool Wars keeps its record on
  // its Overall.
  mostPlayed: {
    by: "winsLosses",
    place: (mode) => (mode === "woolwars" ? "woolwars.overall" : mode),
  },
};
