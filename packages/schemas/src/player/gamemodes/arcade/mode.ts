/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type APIData, formatRaceTime, formatTime } from "@statsify/util";
import {
  EasterSimulator,
  GrinchSimulator,
  HalloweenSimulator,
  ScubaSimulator,
} from "./seasonal-mode.js";
import { Field } from "#metadata";
import { add, deepAdd, deepSub, ratio, sub } from "@statsify/math";

export class BlockingDead {
  @Field()
  wins: number;

  @Field()
  kills: number;

  @Field({ leaderboard: { enabled: false } })
  headshots: number;

  constructor(data: APIData) {
    this.wins = data.wins_dayone;
    this.kills = data.kills_dayone;
    this.headshots = data.headshots_dayone;
  }
}

export class BountyHunters {
  @Field()
  wins: number;

  @Field()
  kills: number;

  @Field()
  bowKills: number;

  @Field()
  swordKills: number;

  @Field()
  deaths: number;

  @Field()
  kdr: number;

  @Field()
  bountyKills: number;

  constructor(data: APIData) {
    this.wins = data.wins_oneinthequiver;
    this.kills = data.kills_oneinthequiver;
    this.bowKills = data.bow_kills_oneinthequiver;
    this.swordKills = data.sword_kills_oneinthequiver;
    this.deaths = data.deaths_oneinthequiver;
    this.kdr = ratio(this.kills, this.deaths);
    this.bountyKills = data.bounty_kills_oneinthequiver;
  }
}

export class CreeperAttack {
  @Field({ leaderboard: { limit: 50_000 } })
  maxWave: number;

  constructor(data: APIData) {
    this.maxWave = data.max_wave;
  }
}

export class DisasterSurvivals {
  @Field({
    leaderboard: { fieldName: "Survivals", name: "Survivals" },
  })
  overall: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Acid Rain Survivals" },
  })
  acidRain: number;

  @Field({ leaderboard: { fieldName: "Survivals", name: "Dragons Survivals" } })
  dragons: number;

  @Field({ leaderboard: { fieldName: "Survivals", name: "Flood Survivals" } })
  flood: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Fragile Ground Survivals" },
  })
  fragileGround: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Lightning Survivals" },
  })
  lightning: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Meteor Shower Survivals" },
  })
  meteorShower: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Sinkhole Survivals" },
  })
  sinkhole: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Solar Flare Survivals" },
  })
  solarFlare: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Stampede Survivals" },
  })
  stampede: number;

  @Field({
    leaderboard: {
      fieldName: "Survivals",
      name: "The Floor is Lava Survivals",
    },
  })
  theFloorIsLava: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "TNT Rain Survivals" },
  })
  tntRain: number;

  @Field({ leaderboard: { fieldName: "Survivals", name: "Tornado Survivals" } })
  tornado: number;

  @Field({ leaderboard: { fieldName: "Survivals", name: "Withers Survivals" } })
  withers: number;

  @Field({
    leaderboard: {
      fieldName: "Survivals",
      name: "Zombie Apocalypse Survivals",
    },
  })
  zombieApocalypse: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Anvil Rain Survivals" },
  })
  anvilRain: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Bat Swarm Survivals" },
  })
  batSwarm: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Blackout Survivals" },
  })
  blackout: number;

  @Field({ leaderboard: { fieldName: "Survivals", name: "Disco Survivals" } })
  disco: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Grounded Survivals" },
  })
  grounded: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Half Health Survivals" },
  })
  halfHealth: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Hot Potato Survivals" },
  })
  hotPotato: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Hypixel Says Survivals" },
  })
  hypixelSays: number;

  @Field({ leaderboard: { fieldName: "Survivals", name: "Nuke Survivals" } })
  nuke: number;

  @Field({ leaderboard: { fieldName: "Survivals", name: "Purge Survivals" } })
  purge: number;

  @Field({
    leaderboard: {
      fieldName: "Survivals",
      name: "Red Light Green Light Survivals",
    },
  })
  redLightGreenLight: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Swappage Survivals" },
  })
  swappage: number;

  @Field({
    leaderboard: { fieldName: "Survivals", name: "Werewolf Survivals" },
  })
  werewolf: number;

  constructor(data: APIData) {
    this.acidRain = data.acid_rain;
    this.dragons = data.dragons;
    this.flood = data.flood;
    this.fragileGround = data.fragile_ground;
    this.lightning = data.lightning;
    this.meteorShower = data.meteor_shower;
    this.sinkhole = data.sinkhole;
    this.solarFlare = data.solar_flare;
    this.stampede = data.stampede;
    this.theFloorIsLava = data.the_floor_is_lava;
    this.tntRain = data.tnt_rain;
    this.tornado = data.tornado;
    this.withers = data.withers;
    this.zombieApocalypse = data.zombie_apocalypse;
    this.anvilRain = data.anvil_rain;
    this.batSwarm = data.bat_swarm;
    this.blackout = data.blackout;
    this.disco = data.disco;
    this.grounded = data.grounded;
    this.halfHealth = data.half_health;
    this.hotPotato = data.hot_potato;
    this.hypixelSays = data.hypixel_says;
    this.nuke = data.nuke;
    this.purge = data.purge;
    this.redLightGreenLight = data.red_light_green_light;
    this.swappage = data.swappage;
    this.werewolf = data.werewolf;
    this.overall = add(
      this.acidRain,
      this.dragons,
      this.flood,
      this.fragileGround,
      this.lightning,
      this.meteorShower,
      this.sinkhole,
      this.solarFlare,
      this.stampede,
      this.theFloorIsLava,
      this.tntRain,
      this.tornado,
      this.withers,
      this.zombieApocalypse,
      this.anvilRain,
      this.batSwarm,
      this.blackout,
      this.disco,
      this.grounded,
      this.halfHealth,
      this.hotPotato,
      this.hypixelSays,
      this.nuke,
      this.purge,
      this.redLightGreenLight,
      this.swappage,
      this.werewolf
    );
  }
}

export class DisastersDeaths {
  @Field({ leaderboard: { fieldName: "Deaths", name: "Deaths" } })
  overall: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Stampede Deaths" } })
  stampede: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Void Deaths" } })
  void: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Withers Deaths" } })
  withers: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Fall Deaths" } })
  fall: number;

  @Field({
    leaderboard: { fieldName: "Deaths", name: "Red Light Green Light Deaths" },
  })
  redLightGreenLight: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Unknown Deaths" } })
  unknown: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Flood Deaths" } })
  flood: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Lightning Deaths" } })
  lightning: number;

  @Field({
    leaderboard: { fieldName: "Deaths", name: "Zombie Apocalypse Deaths" },
  })
  zombieApocalypse: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "TNT Rain Deaths" } })
  tntRain: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Solar Flare Deaths" } })
  solarFlare: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Tornado Deaths" } })
  tornado: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Acid Rain Deaths" } })
  acidRain: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Bat Swarm Deaths" } })
  batSwarm: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Hot Potato Deaths" } })
  hotPotato: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Sinkhole Deaths" } })
  sinkhole: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Dragons Deaths" } })
  dragons: number;

  @Field({
    leaderboard: { fieldName: "Deaths", name: "The Floor is Lava Deaths" },
  })
  theFloorIsLava: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Anvil Rain Deaths" } })
  anvilRain: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Werewolf Deaths" } })
  werewolf: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Disco Deaths" } })
  disco: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Nuke Deaths" } })
  nuke: number;

  @Field({ leaderboard: { fieldName: "Deaths", name: "Hypixel Says Deaths" } })
  hypixelSays: number;

  constructor(data: APIData = {}) {
    this.stampede = data.stampede;
    this.void = data.void;
    this.withers = data.withers;
    this.fall = data.fall;
    this.redLightGreenLight = data.red_light_green_light;
    this.unknown = data.unknown;
    this.flood = data.flood;
    this.lightning = data.lightning;
    this.zombieApocalypse = data.zombie_apocalypse;
    this.tntRain = data.tnt_rain;
    this.solarFlare = data.solar_flare;
    this.tornado = data.tornado;
    this.acidRain = data.acid_rain;
    this.batSwarm = data.bat_swarm;
    this.hotPotato = data.hot_potato;
    this.sinkhole = data.sinkhole;
    this.dragons = data.dragons;
    this.theFloorIsLava = data.the_floor_is_lava;
    this.anvilRain = data.anvil_rain;
    this.werewolf = data.werewolf;
    this.disco = data.disco;
    this.nuke = data.nuke;
    this.hypixelSays = data.hypixel_says;
    this.overall = add(
      this.stampede,
      this.void,
      this.withers,
      this.fall,
      this.redLightGreenLight,
      this.unknown,
      this.flood,
      this.lightning,
      this.zombieApocalypse,
      this.tntRain,
      this.solarFlare,
      this.tornado,
      this.acidRain,
      this.batSwarm,
      this.hotPotato,
      this.sinkhole,
      this.dragons,
      this.theFloorIsLava,
      this.anvilRain,
      this.werewolf,
      this.disco,
      this.nuke,
      this.hypixelSays
    );
  }
}

export class Disasters {
  @Field()
  gamesPlayed: number;

  @Field()
  wins: number;

  @Field()
  losses: number;

  @Field()
  wlr: number;

  @Field({ leaderboard: { formatter: formatTime } })
  playtime: number;

  @Field({ leaderboard: { name: "" } })
  survivals: DisasterSurvivals;

  @Field({ leaderboard: { name: "" } })
  deaths: DisastersDeaths;

  @Field()
  powerups: number;

  constructor(data: APIData = {}, ap: APIData = {}) {
    this.gamesPlayed = data.games_played;
    this.wins = data.wins;
    this.losses = data.losses;
    this.wlr = ratio(this.wins, this.losses);
    this.playtime = (data.time_survived ?? 0) * 1000;
    this.survivals = new DisasterSurvivals(data.survived ?? {});
    this.deaths = new DisastersDeaths(data.deaths ?? {});
    this.powerups = ap.arcade_disasters_prepared;
  }
}

export class DragonWars {
  @Field()
  wins: number;

  @Field()
  kills: number;

  @Field()
  mounts: number;

  constructor(data: APIData, ap: APIData) {
    this.wins = data.wins_dragonwars2;
    this.kills = data.kills_dragonwars2;
    this.mounts = ap.arcade_dw_dragonborn;
  }
}

export class DropperMap {
  @Field()
  completions: number;

  @Field({ leaderboard: { formatter: formatRaceTime, sort: "ASC" } })
  bestTime: number;

  constructor(map: APIData = {}) {
    this.bestTime = map.best_time;
    this.completions = map.completions;
  }
}

export class DropperMaps {
  @Field({ leaderboard: { name: "§cAtlantis§f" } })
  atlantis: DropperMap;

  @Field({ leaderboard: { name: "§aBalloons§f" } })
  balloons: DropperMap;

  @Field({ leaderboard: { name: "§aBBQ§f" } })
  bbq: DropperMap;

  @Field({ leaderboard: { name: "§eBeanstalk§f" } })
  beanstalk: DropperMap;

  @Field({ leaderboard: { name: "§cBirdcage§f" } })
  birdcage: DropperMap;

  @Field({ leaderboard: { name: "§aBoard Games§f" } })
  boardGames: DropperMap;

  @Field({ leaderboard: { name: "§aBridges§f" } })
  bridges: DropperMap;

  @Field({ leaderboard: { name: "§eButterflies§f" } })
  butterflies: DropperMap;

  @Field({ leaderboard: { name: "§eCabin§f" } })
  cabin: DropperMap;

  @Field({ leaderboard: { name: "§eCastle§f" } })
  castle: DropperMap;

  @Field({ leaderboard: { name: "§eCity§f" } })
  city: DropperMap;

  @Field({ leaderboard: { name: "§aDistance§f" } })
  distance: DropperMap;

  @Field({ leaderboard: { name: "§aDistortion§f" } })
  distortion: DropperMap;

  @Field({ leaderboard: { name: "§aDrainage§f" } })
  drainage: DropperMap;

  @Field({ leaderboard: { name: "§eEmoji§f" } })
  emoji: DropperMap;

  @Field({ leaderboard: { name: "§cFactory§f" } })
  factory: DropperMap;

  @Field({ leaderboard: { name: "§eFloating Islands§f" } })
  floatingIslands: DropperMap;

  @Field({ leaderboard: { name: "§cFlytrap§f" } })
  flytrap: DropperMap;

  @Field({ leaderboard: { name: "§cFrogspawn§f" } })
  frogspawn: DropperMap;

  @Field({ leaderboard: { name: "§cGears§f" } })
  gears: DropperMap;

  @Field({ leaderboard: { name: "§eGeometry§f" } })
  geometry: DropperMap;

  @Field({ leaderboard: { name: "§eGlacier§f" } })
  glacier: DropperMap;

  @Field({ leaderboard: { name: "§cHell Gate§f" } })
  hellGate: DropperMap;

  @Field({ leaderboard: { name: "§cIllusion§f" } })
  illusion: DropperMap;

  @Field({ leaderboard: { name: "§cIris§f" } })
  iris: DropperMap;

  @Field({ leaderboard: { name: "§aKingdom Mines§f" } })
  kingdomMines: DropperMap;

  @Field({ leaderboard: { name: "§aKing's Pass§f" } })
  kingsPass: DropperMap;

  @Field({ leaderboard: { name: "§aKraken§f" } })
  kraken: DropperMap;

  @Field({ leaderboard: { name: "§eLaunch Zone§f" } })
  launchZone: DropperMap;

  @Field({ leaderboard: { name: "§eLavafall§f" } })
  lavafall: DropperMap;

  @Field({ leaderboard: { name: "§aLily§f" } })
  lily: DropperMap;

  @Field({ leaderboard: { name: "§eMaelstrom§f" } })
  maelstrom: DropperMap;

  @Field({ leaderboard: { name: "§aMainframe§f" } })
  mainframe: DropperMap;

  @Field({ leaderboard: { name: "§aMicroscope§f" } })
  microscope: DropperMap;

  @Field({ leaderboard: { name: "§eMineshaft§f" } })
  mineshaft: DropperMap;

  @Field({ leaderboard: { name: "§aMushroom§f" } })
  mushroom: DropperMap;

  @Field({ leaderboard: { name: "§eNightlife§f" } })
  nightlife: DropperMap;

  @Field({ leaderboard: { name: "§cOcean§f" } })
  ocean: DropperMap;

  @Field({ leaderboard: { name: "§eOvergrown§f" } })
  overgrown: DropperMap;

  @Field({ leaderboard: { name: "§ePainted§f" } })
  painted: DropperMap;

  @Field({ leaderboard: { name: "§eParadigm§f" } })
  paradigm: DropperMap;

  @Field({ leaderboard: { name: "§aRaindrops§f" } })
  raindrops: DropperMap;

  @Field({ leaderboard: { name: "§eRavine§f" } })
  ravine: DropperMap;

  @Field({ leaderboard: { name: "§eRetro§f" } })
  retro: DropperMap;

  @Field({ leaderboard: { name: "§aRevolve§f" } })
  revolve: DropperMap;

  @Field({ leaderboard: { name: "§cSandworm§f" } })
  sandworm: DropperMap;

  @Field({ leaderboard: { name: "§aSewer§f" } })
  sewer: DropperMap;

  @Field({ leaderboard: { name: "§aSpace§f" } })
  space: DropperMap;

  @Field({ leaderboard: { name: "§eStratocumulus§f" } })
  stratocumulus: DropperMap;

  @Field({ leaderboard: { name: "§eSweets§f" } })
  sweets: DropperMap;

  @Field({ leaderboard: { name: "§aTangle§f" } })
  tangle: DropperMap;

  @Field({ leaderboard: { name: "§aTime§f" } })
  time: DropperMap;

  @Field({ leaderboard: { name: "§eUFO§f" } })
  ufo: DropperMap;

  @Field({ leaderboard: { name: "§aUpside Down§f" } })
  upsideDown: DropperMap;

  @Field({ leaderboard: { name: "§aVintage§f" } })
  vintage: DropperMap;

  @Field({ leaderboard: { name: "§cVortex§f" } })
  vortex: DropperMap;

  @Field({ leaderboard: { name: "§aWarp§f" } })
  warp: DropperMap;

  @Field({ leaderboard: { name: "§eWarportal§f" } })
  warportal: DropperMap;

  @Field({ leaderboard: { name: "§aWell§f" } })
  well: DropperMap;

  @Field({ leaderboard: { name: "§eWestern§f" } })
  western: DropperMap;

  constructor(mapStats: APIData = {}) {
    this.atlantis = new DropperMap(mapStats?.atlantis);
    this.balloons = new DropperMap(mapStats?.balloons);
    this.bbq = new DropperMap(mapStats?.bbq);
    this.beanstalk = new DropperMap(mapStats?.beanstalk);
    this.birdcage = new DropperMap(mapStats?.birdcage);
    this.boardGames = new DropperMap(mapStats?.boardgames);
    this.bridges = new DropperMap(mapStats?.bridges);
    this.butterflies = new DropperMap(mapStats?.butterflies);
    this.cabin = new DropperMap(mapStats?.cabin);
    this.castle = new DropperMap(mapStats?.castle);
    this.city = new DropperMap(mapStats?.city);
    this.distance = new DropperMap(mapStats?.distance);
    this.distortion = new DropperMap(mapStats?.distortion);
    this.drainage = new DropperMap(mapStats?.drainage);
    this.emoji = new DropperMap(mapStats?.emoji);
    this.factory = new DropperMap(mapStats?.factory);
    this.floatingIslands = new DropperMap(mapStats?.floatingislands);
    this.flytrap = new DropperMap(mapStats?.flytrap);
    this.frogspawn = new DropperMap(mapStats?.frogspawn);
    this.gears = new DropperMap(mapStats?.gears);
    this.geometry = new DropperMap(mapStats?.geometry);
    this.glacier = new DropperMap(mapStats?.glacier);
    this.hellGate = new DropperMap(mapStats?.hellgate);
    this.illusion = new DropperMap(mapStats?.illusion);
    this.iris = new DropperMap(mapStats?.iris);
    this.kingdomMines = new DropperMap(mapStats?.kingdommines);
    this.kingsPass = new DropperMap(mapStats?.kingspass);
    this.kraken = new DropperMap(mapStats?.kraken);
    this.launchZone = new DropperMap(mapStats?.launchzone);
    this.lavafall = new DropperMap(mapStats?.lavafall);
    this.lily = new DropperMap(mapStats?.lily);
    this.maelstrom = new DropperMap(mapStats?.maelstrom);
    this.mainframe = new DropperMap(mapStats?.mainframe);
    this.microscope = new DropperMap(mapStats?.microscope);
    this.mineshaft = new DropperMap(mapStats?.mineshaft);
    this.mushroom = new DropperMap(mapStats?.mushroom);
    this.nightlife = new DropperMap(mapStats?.nightlife);
    this.ocean = new DropperMap(mapStats?.ocean);
    this.overgrown = new DropperMap(mapStats?.overgrown);
    this.painted = new DropperMap(mapStats?.painted);
    this.paradigm = new DropperMap(mapStats?.paradigm);
    this.raindrops = new DropperMap(mapStats?.raindrops);
    this.ravine = new DropperMap(mapStats?.ravine);
    this.retro = new DropperMap(mapStats?.retro);
    this.revolve = new DropperMap(mapStats?.revolve);
    this.sandworm = new DropperMap(mapStats?.sandworm);
    this.sewer = new DropperMap(mapStats?.sewer);
    this.space = new DropperMap(mapStats?.space);
    this.stratocumulus = new DropperMap(mapStats?.stratocumulus);
    this.sweets = new DropperMap(mapStats?.sweets);
    this.tangle = new DropperMap(mapStats?.tangle);
    this.time = new DropperMap(mapStats?.time);
    this.ufo = new DropperMap(mapStats?.ufo);
    this.upsideDown = new DropperMap(mapStats?.upsidedown);
    this.vintage = new DropperMap(mapStats?.vintage);
    this.vortex = new DropperMap(mapStats?.vortex);
    this.warp = new DropperMap(mapStats?.warp);
    this.warportal = new DropperMap(mapStats?.warportal);
    this.well = new DropperMap(mapStats?.well);
    this.western = new DropperMap(mapStats?.western);
  }
}

export class Dropper {
  @Field()
  wins: number;

  @Field()
  fails: number;

  @Field()
  mapsCompleted: number;

  @Field()
  gamesPlayed: number;

  @Field()
  gamesFinished: number;

  @Field()
  flawlessGames: number;

  @Field({ leaderboard: { formatter: formatTime, sort: "ASC" } })
  bestTime: number;

  @Field({ leaderboard: { name: "Maps:" } })
  maps: DropperMaps;

  constructor(dropper: APIData = {}) {
    this.wins = dropper.wins;
    this.fails = dropper.fails;
    this.mapsCompleted = dropper.maps_completed;

    this.gamesPlayed = dropper.games_played;
    this.gamesFinished = dropper.games_finished;
    this.flawlessGames = dropper.flawless_games;
    this.bestTime = dropper.fastest_game;

    this.maps = new DropperMaps(dropper.map_stats);
  }
}

export class EnderSpleef {
  @Field()
  wins: number;

  @Field({ store: { default: "none" } })
  trail: string;

  @Field()
  blocksBroken: number;

  @Field()
  tripleShot: number;

  @Field()
  bigShot: number;

  @Field({ leaderboard: { enabled: false } })
  powerupActivations: number;

  constructor(data: APIData) {
    this.wins = data.wins_ender;
    this.trail = data.enderspleef_trail || "none";
    this.blocksBroken = data.blocks_destroyed_ender;

    this.powerupActivations = data.powerup_activations_ender;
    this.bigShot = data.bigshot_powerup_activations_ender;
    this.tripleShot = data.tripleshot_powerup_activations_ender;
  }
}

export class FarmHunt {
  @Field()
  wins: number;

  @Field()
  animalWins: number;

  @Field()
  hunterWins: number;

  @Field()
  kills: number;

  @Field()
  animalKills: number;

  @Field()
  hunterKills: number;

  @Field()
  tauntsUsed: number;

  @Field()
  poopCollected: number;

  constructor(data: APIData) {
    this.wins = data.wins_farm_hunt;
    this.animalWins = data.animal_wins_farm_hunt;
    this.hunterWins = data.hunter_wins_farm_hunt;
    this.kills = data.kills_farm_hunt;
    this.animalKills = data.animal_kills_farm_hunt;
    this.hunterKills = data.hunter_kills_farm_hunt;
    this.poopCollected = add(
      data.poop_collected,
      data.poop_collected_farm_hunt
    );
    this.tauntsUsed = data.taunts_used_farm_hunt;
  }
}

export class Football {
  @Field()
  wins: number;

  @Field()
  goals: number;

  @Field()
  kicks: number;

  @Field()
  powerKicks: number;

  constructor(data: APIData) {
    this.wins = data.wins_soccer;
    this.goals = data.goals_soccer;
    this.kicks = data.kicks_soccer;
    this.powerKicks = data.powerkicks_soccer;
  }
}

export class GalaxyWars {
  @Field()
  wins: number;

  @Field()
  kills: number;

  @Field()
  deaths: number;

  @Field()
  kdr: number;

  @Field()
  empireKills: number;

  @Field()
  rebelKills: number;

  constructor(data: APIData) {
    this.wins = data.sw_game_wins;
    this.kills = data.sw_kills;
    this.deaths = data.sw_deaths;
    this.kdr = ratio(this.kills, this.deaths);
    this.empireKills = data.sw_empire_kills;
    this.rebelKills = data.sw_rebel_kills;
  }
}

export class HideAndSeekMode {
  @Field({
    leaderboard: { additionalFields: ["this.seekerWins", "this.hiderWins"] },
  })
  wins: number;

  @Field({ leaderboard: { additionalFields: ["this.wins"] } })
  seekerWins: number;

  @Field({ leaderboard: { additionalFields: ["this.wins"] } })
  hiderWins: number;

  constructor(data: APIData, mode: string) {
    this.seekerWins = data[`${mode}_seeker_wins_hide_and_seek`];
    this.hiderWins = data[`${mode}_hider_wins_hide_and_seek`];

    this.wins = add(this.seekerWins, this.hiderWins);
  }
}

export class HideAndSeek {
  @Field()
  overall: HideAndSeekMode;

  @Field()
  propHunt: HideAndSeekMode;

  @Field()
  partyPooper: HideAndSeekMode;

  @Field()
  kills: number;

  @Field()
  objectivesCompleted: number;

  constructor(data: APIData, ap: APIData) {
    this.propHunt = new HideAndSeekMode(data, "prop_hunt");
    this.partyPooper = new HideAndSeekMode(data, "party_pooper");
    this.overall = deepAdd(this.propHunt, this.partyPooper);

    this.kills = ap.arcade_hide_and_seek_hider_kills;
    this.objectivesCompleted = ap.arcade_hide_and_seek_master_hider;
  }
}

export class HoleInTheWall {
  @Field({
    leaderboard: {
      additionalFields: [
        "this.highestScoreQualifications",
        "this.highestScoreFinals",
      ],
    },
    historical: {
      additionalFields: [],
    },
  })
  wins: number;

  @Field()
  wallsFaced: number;

  @Field({
    leaderboard: {
      name: "Highest Score - Qualifications",
      fieldName: "Qualifiers PB",
      limit: 50_000,
    },
  })
  highestScoreQualifications: number;

  @Field({
    leaderboard: {
      name: "Highest Score - Finals",
      fieldName: "Finals PB",
      limit: 50_000,
    },
  })
  highestScoreFinals: number;

  constructor(data: APIData) {
    this.wins = data.wins_hole_in_the_wall;
    this.wallsFaced = data.rounds_hole_in_the_wall;
    this.highestScoreQualifications = data.hitw_record_q;
    this.highestScoreFinals = data.hitw_record_f;
  }
}

export class HypixelSaysMode {
  @Field()
  points: number;

  @Field()
  roundsWon: number;

  @Field({
    leaderboard: { additionalFields: ["this.roundsWon", "this.points"] },
  })
  wins: number;

  @Field({ leaderboard: { limit: 50_000 } })
  maxScore: number;

  constructor(data: APIData, mode: "simon" | "santa") {
    this.points = data[`rounds_${mode}_says`];
    this.roundsWon = data[`round_wins_${mode}_says`];
    this.wins = data[`wins_${mode}_says`];
    this.maxScore = data[`top_score_${mode}_says`] ?? 0;
  }
}

export class HypixelSays {
  @Field()
  points: number;

  @Field()
  roundsWon: number;

  @Field({
    leaderboard: { additionalFields: ["this.roundsWon", "this.points"] },
  })
  wins: number;

  @Field({ leaderboard: { limit: 50_000 } })
  maxScore: number;

  @Field()
  simonSays: HypixelSaysMode;

  @Field({ leaderboard: { enabled: false } })
  santaSays: HypixelSaysMode;

  constructor(data: APIData) {
    this.simonSays = new HypixelSaysMode(data, "simon");
    this.santaSays = new HypixelSaysMode(data, "santa");

    this.points = add(this.simonSays.points, this.santaSays.points);
    this.roundsWon = add(this.simonSays.roundsWon, this.santaSays.roundsWon);
    this.wins = add(this.simonSays.wins, this.santaSays.wins);
    this.maxScore = Math.max(this.simonSays.maxScore, this.santaSays.maxScore);
  }
}

export class MiniWalls {
  @Field({ store: { default: "soldier" } })
  kit: string;

  @Field()
  wins: number;

  @Field()
  kills: number;

  @Field()
  deaths: number;

  @Field()
  kdr: number;

  @Field()
  finalKills: number;

  @Field()
  witherDamage: number;

  @Field()
  witherKills: number;

  constructor(data: APIData) {
    this.kit = data.miniwalls_activeKit || "soldier";
    this.wins = data.wins_mini_walls;
    this.kills = data.kills_mini_walls;
    this.deaths = data.deaths_mini_walls;
    this.kdr = ratio(this.kills, this.deaths);
    this.finalKills = data.final_kills_mini_walls;
    this.witherDamage = data.wither_damage_mini_walls;
    this.witherKills = data.wither_kills_mini_walls;
  }
}

export class PartyGames {
  @Field({
    leaderboard: { additionalFields: ["this.roundsWon", "this.starsEarned"] },
  })
  wins: number;

  @Field({ leaderboard: { additionalFields: ["this.roundsWon", "this.wins"] } })
  starsEarned: number;

  @Field({
    leaderboard: { additionalFields: ["this.starsEarned", "this.wins"] },
  })
  roundsWon: number;

  @Field()
  animalSlaughterWins: number;

  @Field()
  anvilSpleefWins: number;

  @Field()
  avalancheWins: number;

  @Field()
  bombardmentWins: number;

  @Field()
  cannonPaintingWins: number;

  @Field()
  chickenRingsWins: number;

  @Field()
  diveWins: number;

  @Field()
  fireLeapersWins: number;

  @Field()
  frozenFloorWins: number;

  @Field()
  highGroundWins: number;

  @Field()
  hoeHoeHoeWins: number;

  @Field()
  jigsawRushWins: number;

  @Field()
  jungleJumpWins: number;

  @Field()
  labEscapeWins: number;

  @Field()
  lawnMoowerWins: number;

  @Field()
  minecartRacingWins: number;

  @Field()
  pigFishingWins: number;

  @Field()
  pigJoustingWins: number;

  @Field()
  rpg16Wins: number;

  @Field()
  shootingRangeWins: number;

  @Field()
  spiderMazeWins: number;

  @Field()
  superSheepWins: number;

  @Field()
  theFloorIsLavaWins: number;

  @Field()
  trampolinioWins: number;

  @Field()
  volcanoWins: number;

  @Field()
  workshopWins: number;

  // The goal of anvil spleef is to live the longest not the shortest so we sort in descending order
  @Field({ leaderboard: { formatter: formatRaceTime } })
  anvilSpleefBestTime: number;

  @Field({ leaderboard: { formatter: formatRaceTime, sort: "ASC" } })
  labEscapeBestTime: number;

  @Field({ leaderboard: { formatter: formatRaceTime, sort: "ASC" } })
  jigsawRushBestTime: number;

  @Field({ leaderboard: { formatter: formatRaceTime, sort: "ASC" } })
  theFloorIsLavaBestTime: number;

  @Field({ leaderboard: { formatter: formatRaceTime, sort: "ASC" } })
  chickenRingsBestTime: number;

  @Field({ leaderboard: { formatter: formatRaceTime, sort: "ASC" } })
  jungleJumpBestTime: number;

  // The goal of bombardment is to live the longest not the shortest so we sort in descending order
  @Field({ leaderboard: { formatter: formatRaceTime } })
  bombardmentBestTime: number;

  @Field({ leaderboard: { formatter: formatRaceTime, sort: "ASC" } })
  minecartRacingBestTime: number;

  @Field({ leaderboard: { formatter: formatRaceTime, sort: "ASC" } })
  spiderMazeBestTime: number;

  @Field()
  animalSlaughterBestScore: number;

  @Field()
  diveBestScore: number;

  @Field()
  highGroundBestScore: number;

  @Field()
  hoeHoeHoeBestScore: number;

  @Field()
  lawnMoowerBestScore: number;

  @Field()
  rpg16BestScore: number;

  constructor(data: APIData) {
    this.wins = add(data.wins_party, data.wins_party_2, data.wins_party_3);
    this.starsEarned = data.total_stars_party;
    this.roundsWon = data.round_wins_party;

    this.animalSlaughterWins = data?.animal_slaughter_round_wins_party;
    this.anvilSpleefWins = data?.anvil_spleef_round_wins_party;
    this.avalancheWins = data?.avalanche_round_wins_party;
    this.bombardmentWins = data?.bombardment_round_wins_party;
    this.cannonPaintingWins = data?.cannon_painting_round_wins_party;
    this.chickenRingsWins = data?.chicken_rings_round_wins_party;
    this.diveWins = data?.dive_round_wins_party;
    this.fireLeapersWins = data?.fire_leapers_round_wins_party;
    this.frozenFloorWins = data?.frozen_floor_round_wins_party;
    this.highGroundWins = data?.high_ground_round_wins_party;
    this.hoeHoeHoeWins = data?.hoe_hoe_hoe_round_wins_party;
    this.jigsawRushWins = data?.jigsaw_rush_round_wins_party;
    this.jungleJumpWins = data?.jungle_jump_round_wins_party;
    this.labEscapeWins = data?.lab_escape_round_wins_party;
    this.lawnMoowerWins = data?.lawn_moower_round_wins_party;
    this.minecartRacingWins = data?.minecart_racing_round_wins_party;
    this.pigFishingWins = data?.pig_fishing_round_wins_party;
    this.pigJoustingWins = data?.pig_jousting_round_wins_party;
    this.rpg16Wins = data?.rpg_16_round_wins_party;
    this.shootingRangeWins = data?.shooting_range_round_wins_party;
    this.spiderMazeWins = data?.spider_maze_round_wins_party;
    this.superSheepWins = data?.super_sheep_round_wins_party;
    this.theFloorIsLavaWins = data?.the_floor_is_lava_round_wins_party;
    this.trampolinioWins = data?.trampolinio_round_wins_party;
    this.volcanoWins = data?.volcano_round_wins_party;
    this.workshopWins = data?.workshop_round_wins_party;

    this.anvilSpleefBestTime = data?.anvil_spleef_best_time_party;
    this.labEscapeBestTime = data?.lab_escape_best_time_party;
    this.jigsawRushBestTime = data?.jigsaw_rush_best_time_party;
    this.theFloorIsLavaBestTime = data?.the_floor_is_lava_best_time_party;
    this.chickenRingsBestTime = data?.chicken_rings_best_time_party;
    this.jungleJumpBestTime = data?.jungle_jump_best_time_party;
    this.bombardmentBestTime = data?.bombardment_best_time_party;
    this.minecartRacingBestTime = data?.minecart_racing_best_time_party;
    this.spiderMazeBestTime = data?.spider_maze_best_time_party;

    this.animalSlaughterBestScore = data?.animal_slaughter_best_score_party;
    this.diveBestScore = data?.dive_best_score_party;
    this.highGroundBestScore = data?.high_ground_best_score_party;
    this.hoeHoeHoeBestScore = data?.hoe_hoe_hoe_best_score_party;
    this.lawnMoowerBestScore = data?.lawn_moower_mowed_best_score_party;
    this.rpg16BestScore = data?.rpg_16_kills_best_score_party;
  }
}

export class PixelPainters {
  @Field()
  wins: number;

  constructor(data: APIData) {
    this.wins = data.wins_draw_their_thing;
  }
}

export class PixelPartyMode {
  @Field()
  wins: number;

  @Field()
  gamesPlayed: number;

  @Field()
  losses: number;

  @Field()
  wlr: number;

  constructor(data: APIData, mode?: string) {
    mode = mode ? `_${mode}` : "";

    this.wins = data.pixel_party?.[`wins${mode}`];
    this.gamesPlayed = data.pixel_party?.[`games_played${mode}`];
    this.losses = sub(this.gamesPlayed, this.wins);
    PixelPartyMode.applyRatios(this);
  }

  static applyRatios(mode: PixelPartyMode) {
    mode.wlr = ratio(mode.wins, mode.losses);
  }
}

export class PixelParty {
  @Field()
  overall: PixelPartyMode;

  @Field()
  normal: PixelPartyMode;

  @Field()
  hyper: PixelPartyMode;

  @Field()
  roundsCompleted: number;

  @Field()
  powerupsCollected: number;

  constructor(data: APIData) {
    this.overall = new PixelPartyMode(data);
    this.hyper = new PixelPartyMode(data, "hyper");

    this.normal = deepSub(this.overall, this.hyper);
    PixelPartyMode.applyRatios(this.normal);

    this.roundsCompleted = data.pixel_party?.rounds_completed;
    this.powerupsCollected = data.pixel_party?.power_ups_collected;
  }
}

export class Seasonal {
  @Field()
  totalWins: number;

  @Field()
  easterSimulator: EasterSimulator;

  @Field()
  grinchSimulator: GrinchSimulator;

  @Field()
  halloweenSimulator: HalloweenSimulator;

  @Field()
  scubaSimulator: ScubaSimulator;

  constructor(data: APIData) {
    this.easterSimulator = new EasterSimulator(data);
    this.grinchSimulator = new GrinchSimulator(data);
    this.halloweenSimulator = new HalloweenSimulator(data);
    this.scubaSimulator = new ScubaSimulator(data);

    this.totalWins = add(
      this.easterSimulator.wins,
      this.grinchSimulator.wins,
      this.halloweenSimulator.wins,
      this.scubaSimulator.wins
    );
  }
}

export class ThrowOut {
  @Field()
  wins: number;

  @Field()
  kills: number;

  @Field()
  deaths: number;

  @Field()
  kdr: number;

  constructor(data: APIData) {
    this.wins = data.wins_throw_out;
    this.kills = data.kills_throw_out;
    this.deaths = data.deaths_throw_out;
    this.kdr = ratio(this.kills, this.deaths);
  }
}

export class ZombiesMapDifficulty {
  @Field({
    leaderboard: { additionalFields: ["this.fastestWin"], limit: 500_000 },
  })
  wins: number;

  @Field({
    leaderboard: {
      sort: "ASC",
      formatter: formatTime,
      additionalFields: ["this.wins"],
      limit: 50_000,
    },
  })
  fastestWin: number;

  @Field({ leaderboard: { enabled: false } })
  kills: number;

  @Field({ leaderboard: { enabled: false } })
  deaths: number;

  @Field({ leaderboard: { enabled: false } })
  bestRound: number;

  @Field()
  doorsOpened: number;

  @Field()
  totalRounds: number;

  public constructor(data: APIData, map: string, difficulty?: string) {
    const mode = `_${map}${difficulty ? `_${difficulty}` : ""}`;

    this.wins = data[`wins_zombies${mode}`];
    this.fastestWin = (data[`fastest_time_30_zombies${mode}`] ?? 0) * 1000;
    this.kills = data[`zombie_kills_zombies${mode}`];
    this.deaths = data[`deaths_zombies${mode}`];
    this.bestRound = data[`best_round_zombies${mode}`];
    this.doorsOpened = data[`doors_opened_zombies${mode}`];
    this.totalRounds = data[`total_rounds_survived_zombies${mode}`];
  }
}

export class ZombiesMap {
  @Field()
  normal: ZombiesMapDifficulty;

  @Field()
  hard: ZombiesMapDifficulty;

  @Field()
  rip: ZombiesMapDifficulty;

  @Field()
  overall: ZombiesMapDifficulty;

  public constructor(data: APIData, map: string) {
    this.normal = new ZombiesMapDifficulty(data, map, "normal");
    this.hard = new ZombiesMapDifficulty(data, map, "hard");
    this.rip = new ZombiesMapDifficulty(data, map, "rip");
    this.overall = new ZombiesMapDifficulty(data, map);

    this.overall.fastestWin = Math.min(
      this.normal.fastestWin || Number.MAX_SAFE_INTEGER,
      this.hard.fastestWin || Number.MAX_SAFE_INTEGER,
      this.rip.fastestWin || Number.MAX_SAFE_INTEGER
    );
    this.overall.fastestWin =
      this.overall.fastestWin === Number.MAX_SAFE_INTEGER ?
        0 :
        this.overall.fastestWin;
  }
}

export class ZombiesOverall {
  @Field({ leaderboard: { limit: 500_000 }, historical: { enabled: false } })
  wins: number;

  @Field({ leaderboard: { enabled: false } })
  kills: number;

  @Field({ leaderboard: { enabled: false } })
  deaths: number;

  @Field({ leaderboard: { enabled: false } })
  bestRound: number;

  @Field()
  doorsOpened: number;

  @Field()
  totalRounds: number;

  constructor(data: APIData) {
    this.wins = data.wins_zombies;
    this.kills = data.zombie_kills_zombies;
    this.deaths = data.deaths_zombies;
    this.bestRound = data.best_round_zombies;
    this.doorsOpened = data.doors_opened_zombies;
    this.totalRounds = data.total_rounds_survived_zombies;
  }
}

export class Zombies {
  @Field()
  public overall: ZombiesOverall;

  @Field()
  deadEnd: ZombiesMap;

  @Field()
  badBlood: ZombiesMap;

  @Field()
  alienArcadium: ZombiesMapDifficulty;

  @Field()
  prison: ZombiesMap;

  constructor(data: APIData) {
    this.overall = new ZombiesOverall(data);
    this.deadEnd = new ZombiesMap(data, "deadend");
    this.badBlood = new ZombiesMap(data, "badblood");

    this.alienArcadium = new ZombiesMapDifficulty(data, "alienarcadium");
    // Alien Arcadium doesn't have different difficulties but fastest time is stored as "normal" difficulty
    this.alienArcadium.fastestWin =
      (data[`fastest_time_30_zombies_alienarcadium_normal`] ?? 0) * 1000;

    this.prison = new ZombiesMap(data, "prison");
  }
}
