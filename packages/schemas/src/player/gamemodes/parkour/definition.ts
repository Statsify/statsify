/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type ExtractGameModes, FormattedGame, GameModes } from "#game";
import type { APIData } from "@statsify/util";
import { formats } from "#definition/format";
import { s } from "#definition/s";

export const PARKOUR_MODES = new GameModes([{ api: "overall" }]);

export type ParkourModes = ExtractGameModes<typeof PARKOUR_MODES>;

const time = (name: string) =>
  s
    .number()
    .format(formats.time)
    .leaderboard({ sort: "ASC", fieldName: "Time", name, limit: 50_000 })
    .optional()
    .raw();

const lobbySchema = (game: string) => time(`${game} Lobby`);

export const ParkourSchema = s
  .object({
    ARCADE: lobbySchema(FormattedGame.ARCADE),
    BEDWARS: lobbySchema(FormattedGame.BEDWARS),
    BLITZSG: lobbySchema(FormattedGame.BLITZSG),
    BUILD_BATTLE: lobbySchema(FormattedGame.BUILD_BATTLE),
    CLASSIC: lobbySchema(FormattedGame.CLASSIC),
    COPS_AND_CRIMS: lobbySchema(FormattedGame.COPS_AND_CRIMS),
    DUELS: lobbySchema(FormattedGame.DUELS),
    HOUSING: lobbySchema(FormattedGame.HOUSING),
    MAIN_LOBBY: time(FormattedGame.MAIN_LOBBY),
    MEGAWALLS: lobbySchema(FormattedGame.MEGAWALLS),
    MURDER_MYSTERY: lobbySchema(FormattedGame.MURDER_MYSTERY),
    PROTOTYPE: lobbySchema(FormattedGame.PROTOTYPE),
    SKYWARS: lobbySchema(FormattedGame.SKYWARS),
    SMASH_HEROES: lobbySchema(FormattedGame.SMASH_HEROES),
    TNT_GAMES: lobbySchema(FormattedGame.TNT_GAMES),
    TOURNAMENT_LOBBY: time(FormattedGame.TOURNAMENT_LOBBY),
    UHC: lobbySchema(FormattedGame.UHC),
    WARLORDS: lobbySchema(FormattedGame.WARLORDS),
    WOOLGAMES: lobbySchema(FormattedGame.WOOLGAMES),
  })
  .leaderboard({ fieldName: `${FormattedGame.PARKOUR} -` });

export type Parkour = s.infer<typeof ParkourSchema>;

export function parseParkour(data: APIData = {}): s.input<typeof ParkourSchema> {
  const getTime = (key: string): number | undefined =>
    data[key]?.reduce?.(
      (best: number | undefined, { timeTook }: APIData) =>
        best === undefined || timeTook < best ? timeTook : best,
      undefined
    );

  return {
    ARCADE: getTime("ArcadeGames2"),
    BEDWARS: getTime("BedwarsSpring2023"),
    BLITZSG: getTime("BlitzLobby"),
    BUILD_BATTLE: getTime("BuildBattle"),
    CLASSIC: getTime("Legacy"),
    COPS_AND_CRIMS: getTime("CopsnCrims2024"),
    DUELS: getTime("Duels"),
    HOUSING: getTime("Housing"),
    MAIN_LOBBY: getTime("mainLobby2022"),
    MEGAWALLS: getTime("MegaWalls"),
    MURDER_MYSTERY: getTime("MurderMystery"),
    PROTOTYPE: getTime("Prototype2025"),
    SKYWARS: getTime("SkywarsStandard2022"),
    SMASH_HEROES: getTime("SuperSmash"),
    TNT_GAMES: getTime("tntLobby2024"),
    TOURNAMENT_LOBBY: getTime("Tourney"),
    UHC: getTime("uhc"),
    WARLORDS: getTime("Warlords"),
    WOOLGAMES: getTime("WoolGames"),
  };
}
