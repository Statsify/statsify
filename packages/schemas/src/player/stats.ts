/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  Arcade,
  ArenaBrawl,
  BedWars,
  BlitzSG,
  BuildBattle,
  Challenges,
  CopsAndCrims,
  Duels,
  General,
  MegaWalls,
  MurderMystery,
  Paintball,
  Parkour,
  Pit,
  Quake,
  Quests,
  SkyWars,
  SmashHeroes,
  SpeedUHC,
  TNTGames,
  TurboKartRacers,
  UHC,
  VampireZ,
  Walls,
  Warlords,
  WoolGames,
} from "./gamemodes/index.js";
import { Field } from "#metadata";
import { FormattedGame } from "#game";
import type { APIData } from "@statsify/util";

export class PlayerStats {
  @Field({ leaderboard: { fieldName: `${FormattedGame.ARCADE} -` } })
  arcade: Arcade;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.ARENA_BRAWL,
      extraDisplay: "this.arenabrawl.naturalPrefix",
    },
  })
  arenabrawl: ArenaBrawl;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.BEDWARS,
      extraDisplay: "this.bedwars.levelFormatted",
    },
  })
  bedwars: BedWars;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.BLITZSG,
      extraDisplay: "this.blitzsg.naturalPrefix",
    },
  })
  blitzsg: BlitzSG;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.BUILD_BATTLE,
      extraDisplay: "this.buildbattle.titleFormatted",
    },
  })
  buildbattle: BuildBattle;

  @Field({ leaderboard: { name: "", fieldName: "§aChallenges§r" } })
  challenges: Challenges;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.COPS_AND_CRIMS,
      extraDisplay: "this.copsandcrims.levelFormatted",
    },
  })
  copsandcrims: CopsAndCrims;

  @Field({ leaderboard: { fieldName: `${FormattedGame.DUELS} -` } })
  duels: Duels;

  @Field({ leaderboard: { fieldName: `${FormattedGame.GENERAL} -` } })
  general: General;

  @Field({ leaderboard: { fieldName: FormattedGame.MEGAWALLS } })
  megawalls: MegaWalls;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.MURDER_MYSTERY,
      extraDisplay: "this.murdermystery.prefix",
    },
  })
  murdermystery: MurderMystery;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.PAINTBALL,
      extraDisplay: "this.paintball.naturalPrefix",
    },
  })
  paintball: Paintball;

  @Field({
    leaderboard: { fieldName: `${FormattedGame.PARKOUR} -` },
  })
  parkour: Parkour;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.PIT,
      extraDisplay: "this.pit.levelFormatted",
    },
  })
  pit: Pit;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.QUAKE,
      extraDisplay: "this.quake.naturalPrefix",
    },
  })
  quake: Quake;

  @Field({
    leaderboard: {
      name: "",
      fieldName: "§eQuests§r",
    },
  })
  quests: Quests;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.SKYWARS,
      extraDisplay: "this.skywars.levelFormatted",
    },
  })
  skywars: SkyWars;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.SMASH_HEROES,
      extraDisplay: "this.smashheroes.levelFormatted",
    },
  })
  smashheroes: SmashHeroes;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.SPEED_UHC,
      extraDisplay: "this.speeduhc.levelFormatted",
    },
  })
  speeduhc: SpeedUHC;

  @Field({ leaderboard: { fieldName: `${FormattedGame.TNT_GAMES} -` } })
  tntgames: TNTGames;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.TURBO_KART_RACERS,
      extraDisplay: "this.turbokartracers.naturalPrefix",
    },
  })
  turbokartracers: TurboKartRacers;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.UHC,
      extraDisplay: "this.uhc.levelFormatted",
    },
  })
  uhc: UHC;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.VAMPIREZ,
    },
  })
  vampirez: VampireZ;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.WALLS,
      extraDisplay: "this.walls.naturalPrefix",
    },
  })
  walls: Walls;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.WARLORDS,
      extraDisplay: "this.warlords.titleFormatted",
    },
  })
  warlords: Warlords;

  @Field({
    leaderboard: {
      fieldName: FormattedGame.WOOLGAMES,
      extraDisplay: "this.woolgames.levelFormatted",
    },
  })
  woolgames: WoolGames;

  constructor(data: APIData = {}) {
    const achievements = data?.achievements ?? {};
    const stats = data?.stats ?? {};
    const legacy = stats.Legacy ?? {};

    this.arcade = new Arcade(stats.Arcade ?? {}, achievements);
    this.arenabrawl = new ArenaBrawl(stats.Arena ?? {}, legacy);
    this.bedwars = new BedWars(stats.Bedwars ?? {});
    this.blitzsg = new BlitzSG(stats.HungerGames ?? {});
    this.buildbattle = new BuildBattle(stats.BuildBattle ?? {}, achievements);
    this.challenges = new Challenges(
      data?.challenges?.all_time ?? {},
      achievements
    );
    this.copsandcrims = new CopsAndCrims(stats.MCGO ?? {});
    this.duels = new Duels(stats.Duels ?? {});
    this.general = new General(data, legacy);
    this.megawalls = new MegaWalls(stats.Walls3 ?? {});
    this.murdermystery = new MurderMystery(
      stats.MurderMystery ?? {},
      achievements
    );
    this.paintball = new Paintball(stats.Paintball ?? {}, legacy);
    this.parkour = new Parkour(data.parkourCompletions ?? {});
    this.pit = new Pit(
      stats.Pit?.profile ?? {},
      stats.Pit?.pit_stats_ptl ?? {}
    );
    this.quake = new Quake(stats.Quake ?? {}, achievements, legacy);
    this.quests = new Quests(data.quests ?? {});
    this.skywars = new SkyWars(stats.SkyWars ?? {}, achievements);
    this.smashheroes = new SmashHeroes(stats.SuperSmash ?? {});
    this.speeduhc = new SpeedUHC(stats.SpeedUHC ?? {});
    this.tntgames = new TNTGames(stats.TNTGames ?? {}, achievements);
    this.turbokartracers = new TurboKartRacers(stats.GingerBread ?? {}, legacy);
    this.uhc = new UHC(stats.UHC ?? {});
    this.vampirez = new VampireZ(stats.VampireZ ?? {}, legacy);
    this.walls = new Walls(stats.Walls ?? {}, legacy);
    this.warlords = new Warlords(stats.Battleground ?? {});
    this.woolgames = new WoolGames(stats.WoolGames ?? {}, achievements);
  }
}
