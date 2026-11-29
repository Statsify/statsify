/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type PageEntry, selectedMode, submodeOptions } from "./layout.js";
import { TNT_GAMES, TNT_WIZARDS_CLASSES } from "@statsify/catalog";

export const TNT_GAMES_PAGE: PageEntry = {
  game: TNT_GAMES,
  // Wizards' classes are submodes, Overall first, the player's own marked.
  modes: TNT_GAMES.modes.getModes().map(({ api, submodes }) =>
    api === "wizards"
      ? {
          key: api,
          submodes: submodeOptions(submodes),
          selected: ({ tntgames }) =>
            selectedMode(
              TNT_GAMES,
              tntgames.wizards.class,
              TNT_WIZARDS_CLASSES,
            ),
        }
      : { key: api },
  ),
  // By wins, which every mode stores; only TNT Run and Bow Spleef store losses.
  mostPlayed: { by: "wins" },
};
