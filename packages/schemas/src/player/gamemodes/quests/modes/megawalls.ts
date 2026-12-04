/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { FormattedGame } from "#game";
import { createGameModeQuests } from "../util.js";

export const MegaWallsQuests = createGameModeQuests({
  game: FormattedGame.MEGAWALLS,
  fieldPrefix: "mega_walls",
  daily: [
    { field: "play", propertyKey: "gameOfTheDay" },
    { field: "win", propertyKey: "win" },
    { field: "kill", propertyKey: "kills" },
    { field: "faithful", propertyKey: "faithful" },
    { field: "aggressor", propertyKey: "aggressor" },
    { field: "defender", propertyKey: "defender" },
  ],
  weekly: [
    { field: "weekly", propertyKey: "megaWaller" },
    { field: "teamwork", propertyKey: "teamwork" },
  ],
});
