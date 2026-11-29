/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { CHALLENGES, shapeKeys } from "@statsify/catalog";
import type { PageEntry } from "./layout.js";

// The schema's order, which the card keeps on a tie, not the registry's.
const GAMES = CHALLENGES.shapes.flatMap(({ modes }) => modes);

export const CHALLENGES_PAGE: PageEntry = {
  game: CHALLENGES,
  name: "§aChallenges",
  played: ({ challenges }) => challenges.total > 0,
  lists: {
    games: GAMES.map((game) => `${game}.total`),
    ...Object.fromEntries(
      GAMES.map((game) => [
        game,
        shapeKeys(CHALLENGES, game)
          .filter((key) => key !== "total")
          .map((key) => `${game}.${key}`),
      ]),
    ),
  },
};
