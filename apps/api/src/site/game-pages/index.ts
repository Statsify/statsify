/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ARCADE_PAGE } from "./arcade.ts";
import { ARENA_BRAWL_PAGE } from "./arenabrawl.ts";
import { BEDWARS_PAGE } from "./bedwars.ts";
import { BLITZSG_PAGE } from "./blitzsg.ts";
import { BUILD_BATTLE_PAGE } from "./buildbattle.ts";
import { CHALLENGES_PAGE } from "./challenges.ts";
import { COPS_AND_CRIMS_PAGE } from "./copsandcrims.ts";
import { DUELS_PAGE } from "./duels.ts";
import { MEGAWALLS_PAGE } from "./megawalls.ts";
import { MURDER_MYSTERY_PAGE } from "./murdermystery.ts";
import { PAINTBALL_PAGE } from "./paintball.ts";
import { PARKOUR_PAGE } from "./parkour.ts";
import { PIT_PAGE } from "./pit.ts";
import { QUAKE_PAGE } from "./quake.ts";
import { QUESTS_PAGE } from "./quests.ts";
import { SKYWARS_PAGE } from "./skywars.ts";
import { SMASH_HEROES_PAGE } from "./smashheroes.ts";
import { SPEED_UHC_PAGE } from "./speeduhc.ts";
import { TNT_GAMES_PAGE } from "./tntgames.ts";
import { TURBO_KART_RACERS_PAGE } from "./turbokartracers.ts";
import { UHC_PAGE } from "./uhc.ts";
import { VAMPIREZ_PAGE } from "./vampirez.ts";
import { WALLS_PAGE } from "./walls.ts";
import { WARLORDS_PAGE } from "./warlords.ts";
import { WOOL_GAMES_PAGE } from "./woolgames.ts";
import { type GameId, GameIdMapping } from "@statsify/schemas";
import { type PageEntry, pageModes } from "./layout.ts";

export { buildGameContent, buildStatsPage, pageModes, pageName } from "./layout.ts";

const REGISTRY = [...new Set(Object.values(GameIdMapping))];
const registryIndex = ({ game }: PageEntry) =>
  game.id ? REGISTRY.indexOf(game.id) : REGISTRY.length;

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

export const pageSubmodes = (layout: PageEntry, mode: string): string[] | undefined =>
  pageModes(layout)
    .find(({ key }) => key === mode)
    ?.submodes?.map(({ key }) => key);

// The page URL omits the first mode and submode.
export function boardGamePage(
  field: string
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

export const pagePeriods = (layout: PageEntry): string[] => [
  ...new Set(pageModes(layout).flatMap(({ key }) => layout.periods?.(key) ?? [])),
];

if (import.meta.vitest) {
  const { describe, expect, it } = import.meta.vitest;
  const { Player } = await import("@statsify/schemas");
  const { GameStatsPageSchema } = await import("@statsify/contract/site");
  const { buildStatsPage } = await import("./layout.ts");

  describe("game pages", () => {
    it("marks no mode when nothing was played, the first of a tie, and a mode by where it's stored", () => {
      const player = new Player({ uuid: "0", displayname: "test" });
      const marked = () =>
        buildStatsPage(player, DUELS_PAGE, "overall").modes.find(({ mostPlayed }) => mostPlayed);
      expect(marked()).toBeUndefined();
      player.stats.duels.sumo.wins = 3;
      player.stats.duels.bow.losses = 3;
      expect(marked()).toMatchObject({ key: "bow", mostPlayed: "winsLosses" });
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
          for (const submode of submodes?.map(({ key }) => key) ?? [undefined]) {
            expect(
              () =>
                GameStatsPageSchema.parse({
                  ...buildStatsPage(player, entry, mode, submode),
                  games: [],
                }),
              mode
            ).not.toThrow();
          }
        }
      });
    }
  });
}
