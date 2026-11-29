/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ARCADE_PAGE } from "./arcade.js";
import { ARENA_BRAWL_PAGE } from "./arenabrawl.js";
import { BEDWARS_PAGE } from "./bedwars.js";
import { BLITZSG_PAGE } from "./blitzsg.js";
import { BUILD_BATTLE_PAGE } from "./buildbattle.js";
import { CHALLENGES_PAGE } from "./challenges.js";
import { COPS_AND_CRIMS_PAGE } from "./copsandcrims.js";
import { DUELS_PAGE } from "./duels.js";
import { MEGAWALLS_PAGE } from "./megawalls.js";
import { MURDER_MYSTERY_PAGE } from "./murdermystery.js";
import { PAINTBALL_PAGE } from "./paintball.js";
import { PARKOUR_PAGE } from "./parkour.js";
import { PIT_PAGE } from "./pit.js";
import { QUAKE_PAGE } from "./quake.js";
import { QUESTS_PAGE } from "./quests.js";
import { SKYWARS_PAGE } from "./skywars.js";
import { SMASH_HEROES_PAGE } from "./smashheroes.js";
import { SPEED_UHC_PAGE } from "./speeduhc.js";
import { TNT_GAMES_PAGE } from "./tntgames.js";
import { TURBO_KART_RACERS_PAGE } from "./turbokartracers.js";
import { UHC_PAGE } from "./uhc.js";
import { VAMPIREZ_PAGE } from "./vampirez.js";
import { WALLS_PAGE } from "./walls.js";
import { WARLORDS_PAGE } from "./warlords.js";
import { WOOL_GAMES_PAGE } from "./woolgames.js";
import { type GameId, GameIdMapping } from "@statsify/schemas";
import { type PageEntry, pageModes } from "./layout.js";

export {
  buildGameContent,
  buildStatsPage,
  pageModes,
  pageName,
} from "./layout.js";

/**
 * Where a game comes in the game registry; a page that isn't a game's comes
 * after every game.
 */
const REGISTRY = [...new Set(Object.values(GameIdMapping))];
const registryIndex = ({ game }: PageEntry) =>
  game.id ? REGISTRY.indexOf(game.id) : REGISTRY.length;

/**
 * The site's game pages, each at `/player/<name>/<game key>`, in the registry's
 * order (the game nav's).
 */
export const GAME_PAGES: PageEntry[] = [
  ARCADE_PAGE,
  ARENA_BRAWL_PAGE,
  BEDWARS_PAGE,
  BLITZSG_PAGE,
  BUILD_BATTLE_PAGE,
  CHALLENGES_PAGE,
  COPS_AND_CRIMS_PAGE,
  DUELS_PAGE,
  MEGAWALLS_PAGE,
  MURDER_MYSTERY_PAGE,
  PAINTBALL_PAGE,
  PARKOUR_PAGE,
  PIT_PAGE,
  QUAKE_PAGE,
  QUESTS_PAGE,
  SKYWARS_PAGE,
  SMASH_HEROES_PAGE,
  SPEED_UHC_PAGE,
  TNT_GAMES_PAGE,
  TURBO_KART_RACERS_PAGE,
  UHC_PAGE,
  VAMPIREZ_PAGE,
  WALLS_PAGE,
  WARLORDS_PAGE,
  WOOL_GAMES_PAGE,
].toSorted((a, b) => registryIndex(a) - registryIndex(b));

export const findGamePage = (segment: string): PageEntry | undefined =>
  GAME_PAGES.find((layout) => layout.game.key === segment);

// Every game with a panel on the player page has a page.
export const getGamePageKey = (id: GameId): string => {
  const page = GAME_PAGES.find((layout) => layout.game.id === id)?.game.key;
  if (!page) throw new Error(`${id} has no game page`);
  return page;
};

/** The submodes a page's mode offers, or none; the first is the default. */
export const pageSubmodes = (
  layout: PageEntry,
  mode: string,
): string[] | undefined =>
  pageModes(layout)
    .find(({ key }) => key === mode)
    ?.submodes?.map(({ key }) => key);

/**
 * The game page a leaderboard's rows open (`stats.duels.bridge.doubles.wins` is
 * Duels at Bridge, Doubles), or none
 * where the game has no page. The first mode and submode go unnamed, as the
 * page's own URL has them.
 */
export function boardGamePage(
  field: string,
): { game: string; mode?: string; submode?: string } | undefined {
  const [, game = "", ...below] = field.split(".");
  const layout = findGamePage(game);
  if (!layout) return undefined;
  const modes = pageModes(layout);
  const isMode = (key = "") => modes.some((spec) => spec.key === key);
  // Quests keep each game's boards below the period
  // (`stats.quests.overall.ARCADE.total`).
  const [mode = "", submode = ""] =
    below[0] === "overall" && isMode(below[1]) ? below.slice(1) : below;
  if (!isMode(mode)) return { game: layout.game.key };
  const submodes = pageSubmodes(layout, mode) ?? [];

  return {
    game: layout.game.key,
    ...(mode !== modes[0].key && { mode }),
    ...(submodes.includes(submode) && submode !== submodes[0] && { submode }),
  };
}

/**
 * Every period any of a page's modes covers, or none for a page without
 * periods.
 */
export const pagePeriods = (layout: PageEntry): string[] => [
  ...new Set(
    pageModes(layout).flatMap(({ key }) => layout.periods?.(key) ?? []),
  ),
];

if (import.meta.vitest) {
  const { describe, expect, it } = import.meta.vitest;
  const { Player } = await import("@statsify/schemas");
  const { GameStatsPageSchema } = await import("@statsify/contract");
  const { buildStatsPage } = await import("./layout.js");

  describe("game pages", () => {
    it("marks no mode when nothing was played, the first of a tie, and a mode by where it's stored", () => {
      const player = new Player({ uuid: "0", displayname: "test" });
      const marked = () =>
        buildStatsPage(player, DUELS_PAGE, "overall").modes.find(
          ({ mostPlayed }) => mostPlayed,
        );
      expect(marked()).toBeUndefined();
      player.stats.duels.sumo.wins = 3;
      player.stats.duels.bow.losses = 3;
      expect(marked()).toMatchObject({ key: "bow", mostPlayed: "winsLosses" });
      // Bridge is weighed at `bridge.overall`, and Spleef, which has no
      // Overall, by its two submodes added up.
      player.stats.duels.bridge.overall.wins = 4;
      expect(marked()?.key).toBe("bridge");
      player.stats.duels.spleef.spleef.wins = 3;
      player.stats.duels.spleef.bowSpleef.losses = 2;
      expect(marked()?.key).toBe("spleef");
    });

    it("links a board's rows without the first mode or submode, as the game page's URL has them", () => {
      expect(boardGamePage("stats.duels.overall.wins")).toEqual({
        game: "duels",
      });
      expect(boardGamePage("stats.duels.bridge.overall.wins")).toEqual({
        game: "duels",
        mode: "bridge",
      });
      expect(boardGamePage("stats.duels.bridge.doubles.wins")).toEqual({
        game: "duels",
        mode: "bridge",
        submode: "doubles",
      });
    });

    for (const entry of GAME_PAGES) {
      it(`${entry.game.key}: every mode's stats page fits the contract, for a player who never played`, () => {
        const player = new Player({ uuid: "0", displayname: "test" });
        for (const { key: mode, submodes } of pageModes(entry)) {
          for (const submode of submodes?.map(({ key }) => key) ?? [
            undefined,
          ]) {
            expect(
              () =>
                GameStatsPageSchema.parse({
                  ...buildStatsPage(player, entry, mode, submode),
                  games: [],
                }),
              mode,
            ).not.toThrow();
          }
        }
      });
    }
  });
}
