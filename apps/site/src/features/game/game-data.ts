/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type CardChoice, isGameCard } from "@statsify/profiles/protocol";
import { orpc } from "~/lib/orpc";
import type { GameContent, GameStatsPage } from "@statsify/contract";
import type { QueryClient } from "@tanstack/react-query";

export type { GameContent, GameStatsPage };

// What every game page has around the stats: the player, game and switchers.
export type GameFrame = Omit<GameStatsPage, "stats">;

// The card's title after the game's name, each part null where it has none.
export interface Heading {
  word: string | null;
  mode: string | null;
}

/**
 * How long a loaded game page stays fresh in the query cache; matches the
 * page's edge TTL.
 */
const PAGE_STALE_MS = 60_000;

/**
 * One page of a player's game: a mode, or a mode's submode, in one of its
 * periods. Each is left out when it is the
 * first, as in the URL.
 */
export const gamePageQuery = (
  uuid: string,
  game: string,
  mode?: string,
  submode?: string,
  period?: string,
) =>
  orpc.player.game.queryOptions({
    input: { uuid, game, mode, submode, period },
    staleTime: PAGE_STALE_MS,
  });

// It changes only with a deploy, so it's kept for the visit.
export const gameContentQuery = (game: string) =>
  orpc.content.game.queryOptions({ input: { game }, staleTime: Infinity });

// Loaders import ./stats only for these, keeping it out of the shared bundle.
export const STATS_GAMES = [
  "arcade",
  "arenabrawl",
  "bedwars",
  "blitzsg",
  "buildbattle",
  "challenges",
  "copsandcrims",
  "duels",
  "megawalls",
  "murdermystery",
  "paintball",
  "parkour",
  "pit",
  "quake",
  "quests",
  "skywars",
  "smashheroes",
  "speeduhc",
  "tntgames",
  "turbokartracers",
  "uhc",
  "vampirez",
  "walls",
  "warlords",
  "woolgames",
] as const;

const isStatsGame = (game: string) => STATS_GAMES.some((key) => key === game);

export async function preloadStatsGame(game: string) {
  if (!isStatsGame(game)) return;
  // The page imports the game again as it renders, and shows that failure.
  await import("./stats")
    .then(({ loadStatsGame }) => loadStatsGame(game))
    .catch(() => {});
}

export function prefetchStatsGame(queryClient: QueryClient, game: string) {
  if (!isStatsGame(game)) return;
  void queryClient.prefetchQuery(gameContentQuery(game));
  void preloadStatsGame(game);
}

/** The `?mode=` of a page: none for the game's first mode. */
export const modeSearch = (
  page: Pick<GameFrame, "modes">,
  mode: string,
): string | undefined => (mode === page.modes[0]?.key ? undefined : mode);

/**
 * The `&submode=` of a page: none for a mode's first submode, or a mode without
 * any.
 */
export const submodeSearch = (
  page: Pick<GameFrame, "submodes">,
  submode: string | null,
): string | undefined =>
  submode === null || submode === page.submodes[0]?.key ? undefined : submode;

/**
 * The `&period=` of a page: none for its first period (all time), or a page
 * without periods.
 */
export const periodSearch = (
  page: Pick<GameFrame, "periods">,
  period: string | undefined,
): string | undefined =>
  period === undefined || period === page.periods?.[0] ? undefined : period;

/**
 * The card's title: the game, the word after it ("Stats") and the mode as the
 * card names it. It lives here, not with
 * the game view, because the route's `head()` uses it, and every page's first
 * load carries what `head()` imports.
 */
export function headingText(
  page: Pick<GameFrame, "game"> & { heading: Heading },
  word: (key: string) => string,
): string {
  const { name } = page.game;
  const { word: key, mode } = page.heading;
  return `§l${name}${key ? ` §f${word(key)}` : ""}${mode ? ` §r(${mode}§r)` : ""}`;
}

/**
 * The card a page unfurls with: its game's, where the pool draws one for the
 * page, else the general card.
 */
export const unfurlCard = (page: GameFrame): CardChoice =>
  isGameCard(page.game.key, page.mode, page.period)
    ? {
        card: page.game.key,
        mode: page.mode,
        ...(page.submode !== null && { submode: page.submode }),
        ...(page.period !== undefined && { period: page.period }),
        ...(page.window && { window: page.window }),
      }
    : { card: "general" };
