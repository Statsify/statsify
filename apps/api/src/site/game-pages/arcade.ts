/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ARCADE,
  DROPPER_DIFFICULTIES,
  shapeAt,
  shapeKeys,
} from "@statsify/catalog";
import { type PageEntry, submodeOptions } from "./layout.js";
import { removeFormatting } from "@statsify/util";

const listStats = (
  place: string,
  filter: (key: string) => boolean = () => true,
) =>
  shapeKeys(ARCADE, place)
    .filter(filter)
    .map((key) => `${place}.${key}`);

const listRounds = (suffix: string) =>
  listStats("partyGames", (key) => key.endsWith(suffix));

const DROPPER_LISTS = Object.fromEntries(
  DROPPER_DIFFICULTIES.flatMap(({ name, maps }) =>
    ["bestTime", "completions"].map((stat) => [
      `dropper.${removeFormatting(name).toLowerCase()}.${stat}`,
      maps.map(([map]) => `dropper.maps.${map}.${stat}`),
    ]),
  ),
);

const SEASONAL_GAMES = ARCADE.shapes
  .flatMap(({ modes }) => modes)
  .filter((place) => place.startsWith("seasonal."));

export const ARCADE_PAGE: PageEntry = {
  game: ARCADE,
  // Zombies' maps split its games, so they get a switcher; the other cards'
  // sub-pages are sections.
  modes: ARCADE.modes
    .getModes()
    .map(({ api, submodes }) =>
      api === "zombies"
        ? { key: api, submodes: submodeOptions(submodes) }
        : { key: api },
    ),
  mostPlayed: {
    by: "wins",
    place: (mode) => {
      // Seasonal's own total is `totalWins`, so its four games' wins add up.
      if (mode === "seasonal") return SEASONAL_GAMES;
      return shapeAt(ARCADE, `${mode}.overall`) ? `${mode}.overall` : mode;
    },
  },
  lists: {
    "disasters.survivals": listStats("disasters.survivals"),
    "disasters.deaths": listStats("disasters.deaths"),
    ...DROPPER_LISTS,
    "partyGames.bestTimes": listRounds("BestTime"),
    "partyGames.bestScores": listRounds("BestScore"),
    "partyGames.roundWins": listRounds("Wins"),
  },
};
