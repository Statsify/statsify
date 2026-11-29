/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  QUESTS,
  QUEST_PERIODS,
  QUEST_TIMES,
  type QuestPeriod,
  shapeKeys,
} from "@statsify/catalog";
import type { PageEntry } from "./layout.js";
import { questPeriodStart } from "@statsify/schemas";

const GAMES = QUESTS.modes.getApiModes().filter((mode) => mode !== "overall");

const listQuests = (period: QuestPeriod, game: string) =>
  shapeKeys(QUESTS, `${period}.${game}`)
    .filter((key) => key !== "total")
    .map((key) => `${period}.${game}.${key}`);

// Monthly is offered where a game has a monthly quest (SkyWars), as on the bot.
const MONTHLY = [
  "overall",
  ...GAMES.filter((game) => listQuests("monthly", game).length > 0),
];

// The bot's `/quests`, its four subcommands a period switcher on the page.
export const QUESTS_PAGE: PageEntry = {
  game: QUESTS,
  name: "§eQuests",
  periods: (mode) =>
    MONTHLY.includes(mode)
      ? QUEST_PERIODS
      : QUEST_PERIODS.filter((period) => period !== "monthly"),
  // A period starts from the fetch, not now.
  periodStart: (period, at) => questPeriodStart(QUEST_TIMES[period], at),
  played: ({ quests }) => quests.total > 0,
  lists: Object.fromEntries(
    QUEST_PERIODS.flatMap((period) => [
      [
        period,
        GAMES.filter(
          (game) => period === "overall" || listQuests(period, game).length > 0,
        ).map((game) => `${period}.${game}.total`),
      ],
      ...GAMES.map((game) => [`${period}.${game}`, listQuests(period, game)]),
    ]),
  ),
};
