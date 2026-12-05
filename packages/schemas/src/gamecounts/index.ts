/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import { GameCodeMapping } from "#game";
import type { APIData } from "@statsify/util";

export class GamePlayers {
  @Field()
  players: number;

  @Field()
  modes?: Record<string, number>;

  constructor(game: APIData) {
    this.players = game?.players;
    this.modes = game?.modes;
  }
}

export class GameCounts {
  @Field()
  ARCADE: GamePlayers;

  @Field()
  ARENA_BRAWL: GamePlayers;

  @Field()
  BEDWARS: GamePlayers;

  @Field()
  BLITZSG: GamePlayers;

  @Field()
  BUILD_BATTLE: GamePlayers;

  @Field()
  COPS_AND_CRIMS: GamePlayers;

  @Field()
  DUELS: GamePlayers;

  @Field()
  HOUSING: GamePlayers;

  @Field()
  IDLE: GamePlayers;

  @Field()
  LIMBO: GamePlayers;

  @Field()
  MAIN_LOBBY: GamePlayers;

  @Field()
  MEGAWALLS: GamePlayers;

  @Field()
  MURDER_MYSTERY: GamePlayers;

  @Field()
  PAINTBALL: GamePlayers;

  @Field()
  PIT: GamePlayers;

  @Field()
  PROTOTYPE: GamePlayers;

  @Field()
  QUAKE: GamePlayers;

  @Field()
  QUEUE: GamePlayers;

  @Field()
  REPLAY: GamePlayers;

  @Field()
  SKYBLOCK: GamePlayers;

  @Field()
  SKYWARS: GamePlayers;

  @Field()
  SMASH_HEROES: GamePlayers;

  @Field()
  SMP: GamePlayers;

  @Field()
  SPEED_UHC: GamePlayers;

  @Field()
  TNT_GAMES: GamePlayers;

  @Field()
  TOURNAMENT_LOBBY: GamePlayers;

  @Field()
  TURBO_KART_RACERS: GamePlayers;

  @Field()
  UHC: GamePlayers;

  @Field()
  VAMPIREZ: GamePlayers;

  @Field()
  WALLS: GamePlayers;

  @Field()
  WARLORDS: GamePlayers;

  @Field()
  WOOLGAMES: GamePlayers;

  constructor(data: APIData = {}) {
    this.ARCADE = new GamePlayers(data[GameCodeMapping.ARCADE]);
    this.ARENA_BRAWL = new GamePlayers({
      players: data[GameCodeMapping.CLASSIC]?.modes?.[GameCodeMapping.ARENA_BRAWL],
    });
    this.BEDWARS = new GamePlayers(data[GameCodeMapping.BEDWARS]);
    this.BLITZSG = new GamePlayers(data[GameCodeMapping.BLITZSG]);
    this.BUILD_BATTLE = new GamePlayers(data[GameCodeMapping.BUILD_BATTLE]);
    this.COPS_AND_CRIMS = new GamePlayers(data[GameCodeMapping.COPS_AND_CRIMS]);
    this.DUELS = new GamePlayers(data[GameCodeMapping.DUELS]);
    this.HOUSING = new GamePlayers(data[GameCodeMapping.HOUSING]);
    this.IDLE = new GamePlayers(data[GameCodeMapping.IDLE]);
    this.LIMBO = new GamePlayers(data[GameCodeMapping.LIMBO]);
    this.MAIN_LOBBY = new GamePlayers(data[GameCodeMapping.MAIN_LOBBY]);
    this.MEGAWALLS = new GamePlayers(data[GameCodeMapping.MEGAWALLS]);
    this.MURDER_MYSTERY = new GamePlayers(data[GameCodeMapping.MURDER_MYSTERY]);
    this.PAINTBALL = new GamePlayers({
      players: data[GameCodeMapping.CLASSIC]?.modes?.[GameCodeMapping.PAINTBALL],
    });
    this.PIT = new GamePlayers(data[GameCodeMapping.PIT]);
    this.PROTOTYPE = new GamePlayers(data[GameCodeMapping.PROTOTYPE]);
    this.QUAKE = new GamePlayers({
      players: data[GameCodeMapping.CLASSIC]?.modes?.[GameCodeMapping.QUAKE],
    });

    this.QUEUE = new GamePlayers(data[GameCodeMapping.QUEUE]);
    this.REPLAY = new GamePlayers(data[GameCodeMapping.REPLAY]);
    this.SKYBLOCK = new GamePlayers(data[GameCodeMapping.SKYBLOCK]);
    this.SKYWARS = new GamePlayers(data[GameCodeMapping.SKYWARS]);
    this.SMASH_HEROES = new GamePlayers(data[GameCodeMapping.SMASH_HEROES]);
    this.SMP = new GamePlayers(data[GameCodeMapping.SMP]);
    this.SPEED_UHC = new GamePlayers(data[GameCodeMapping.SPEED_UHC]);
    this.TNT_GAMES = new GamePlayers(data[GameCodeMapping.TNT_GAMES]);
    this.TOURNAMENT_LOBBY = new GamePlayers(data[GameCodeMapping.TOURNAMENT_LOBBY]);
    this.TURBO_KART_RACERS = new GamePlayers({
      players: data[GameCodeMapping.CLASSIC]?.modes?.[GameCodeMapping.TURBO_KART_RACERS],
    });

    this.UHC = new GamePlayers(data[GameCodeMapping.UHC]);
    this.VAMPIREZ = new GamePlayers({
      players: data[GameCodeMapping.CLASSIC]?.modes?.[GameCodeMapping.VAMPIREZ],
    });

    this.WALLS = new GamePlayers({
      players: data[GameCodeMapping.CLASSIC]?.modes?.[GameCodeMapping.WALLS],
    });

    this.WARLORDS = new GamePlayers(data[GameCodeMapping.WARLORDS]);
    this.WOOLGAMES = new GamePlayers(data[GameCodeMapping.WOOLGAMES]);
  }
}
