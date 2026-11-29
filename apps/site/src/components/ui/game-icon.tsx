/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { GameId } from "@statsify/schemas";

const GAME_ICONS = new Set<string>([
  "ARCADE",
  "ARENA_BRAWL",
  "BEDWARS",
  "BLITZSG",
  "BUILD_BATTLE",
  "CLASSIC",
  "COPS_AND_CRIMS",
  "CRAZY_WALLS",
  "DUELS",
  "GENERAL",
  "HOUSING",
  "MAIN_LOBBY",
  "MEGAWALLS",
  "MURDER_MYSTERY",
  "PAINTBALL",
  "PARKOUR",
  "PIT",
  "PROTOTYPE",
  "QUAKE",
  "REPLAY",
  "SKYBLOCK",
  "SKYCLASH",
  "SKYWARS",
  "SMASH_HEROES",
  "SMP",
  "SPEED_UHC",
  "TNT_GAMES",
  "TOURNAMENT_LOBBY",
  "TURBO_KART_RACERS",
  "UHC",
  "VAMPIREZ",
  "WALLS",
  "WARLORDS",
  "WOOLGAMES",
] as const satisfies GameId[]);

export const hasGameIcon = (game: string): game is GameId =>
  GAME_ICONS.has(game);

export function GameIcon({ game, alt = "" }: { game: GameId; alt?: string }) {
  if (!hasGameIcon(game)) throw new Error(`Unsupported GameIcon ${game}`);

  return (
    <img
      src={`/games/${game}.png`}
      width={32}
      height={32}
      alt={alt}
      loading="lazy"
      decoding="async"
    />
  );
}
