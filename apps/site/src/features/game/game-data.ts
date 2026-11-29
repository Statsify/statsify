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

export type GameFrame = Omit<GameStatsPage, "stats">;

export interface Heading {
  word: string | null;
  mode: string | null;
}

// The route's head uses this without loading the game view.
export function headingText(
  page: Pick<GameFrame, "game"> & { heading: Heading },
  word: (key: string) => string,
): string {
  const { name } = page.game;
  const { word: key, mode } = page.heading;
  return `§l${name}${key ? ` §f${word(key)}` : ""}${mode ? ` §r(${mode}§r)` : ""}`;
}

// Match the game page's edge TTL.
const PAGE_STALE_MS = 60_000;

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

// Game content changes only on deploy.
export const gameContentQuery = (game: string) =>
  orpc.content.game.queryOptions({ input: { game }, staleTime: Infinity });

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
  // The page retries a failed preload and reports any import failure.
  await import("./stats")
    .then(({ loadStatsGame }) => loadStatsGame(game))
    .catch(() => {});
}

export function prefetchStatsGame(queryClient: QueryClient, game: string) {
  if (!isStatsGame(game)) return;
  void queryClient.prefetchQuery(gameContentQuery(game));
  void preloadStatsGame(game);
}

export const modeSearch = (
  page: Pick<GameFrame, "modes">,
  mode: string,
): string | undefined => (mode === page.modes[0]?.key ? undefined : mode);

export const submodeSearch = (
  page: Pick<GameFrame, "submodes">,
  submode: string | null,
): string | undefined =>
  submode === null || submode === page.submodes[0]?.key ? undefined : submode;

export const periodSearch = (
  page: Pick<GameFrame, "periods">,
  period: string | undefined,
): string | undefined =>
  period === undefined || period === page.periods?.[0] ? undefined : period;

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
