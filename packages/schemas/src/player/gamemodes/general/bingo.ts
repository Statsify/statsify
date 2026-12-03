/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import type { APIData } from "@statsify/util";

export class BingoCasualEasy2026 {
  @Field({ leaderboard: { enabled: false } })
  iSurvivedAnniversaryBingo: number;

  @Field({ leaderboard: { enabled: false } })
  theEvilDead: number;

  @Field({ leaderboard: { enabled: false } })
  festiveSpirit: number;

  @Field({ leaderboard: { enabled: false } })
  goal: number;

  @Field({ leaderboard: { enabled: false } })
  nailedIt: number;

  @Field({ leaderboard: { enabled: false } })
  readyAim: number;

  @Field({ leaderboard: { enabled: false } })
  ifYouGiveAHouseACookie: number;

  @Field({ leaderboard: { enabled: false } })
  beginnerEggHunter: number;

  @Field({ leaderboard: { enabled: false } })
  seasonalStar: number;

  @Field({ leaderboard: { enabled: false } })
  oneWithTheFish: number;

  @Field({ leaderboard: { enabled: false } })
  shoppingRun: number;

  @Field({ leaderboard: { enabled: false } })
  goldenSun: number;

  @Field({ leaderboard: { enabled: false } })
  readyOrNot: number;

  @Field({ leaderboard: { enabled: false } })
  creepShow: number;

  @Field({ leaderboard: { enabled: false } })
  theThing: number;

  @Field({ leaderboard: { enabled: false } })
  homeRun: number;

  constructor(data: APIData = {}) {
    this.iSurvivedAnniversaryBingo = data.Disasterssurvive;
    this.theEvilDead = data.Arcadeevildead;
    this.festiveSpirit = data.Bbvote;
    this.goal = data.Arcadefootballgoal;
    this.nailedIt = data.Bbguess;
    this.readyAim = data.Murderbowgold;
    this.ifYouGiveAHouseACookie = data.Housingcookie;
    this.beginnerEggHunter = data.Arcadebeginneregghunter;
    this.seasonalStar = data.Arcadeseasonalstar;
    this.oneWithTheFish = data.Maincatchfish;
    this.shoppingRun = data.Arcadeshoppingrun;
    this.goldenSun = data.Murdergoldensun;
    this.readyOrNot = data.Murderreadyornot;
    this.creepShow = data.Arcadecreepshow;
    this.theThing = data.Bbthething;
    this.homeRun = data.Arcademanywinseasy;
  }
}

export class BingoPvPEasy2026 {
  @Field({ leaderboard: { enabled: false } })
  elfish: number;

  @Field({ leaderboard: { enabled: false } })
  spleefVictor: number;

  @Field({ leaderboard: { enabled: false } })
  willItHatch: number;

  @Field({ leaderboard: { enabled: false } })
  bloodhound: number;

  @Field({ leaderboard: { enabled: false } })
  quakeVictor: number;

  @Field({ leaderboard: { enabled: false } })
  eatThis: number;

  @Field({ leaderboard: { enabled: false } })
  suitUp: number;

  @Field({ leaderboard: { enabled: false } })
  feelingLight: number;

  @Field({ leaderboard: { enabled: false } })
  brightAndEarly: number;

  @Field({ leaderboard: { enabled: false } })
  bloodHealing: number;

  @Field({ leaderboard: { enabled: false } })
  aLongWayDown: number;

  @Field({ leaderboard: { enabled: false } })
  shiny: number;

  @Field({ leaderboard: { enabled: false } })
  flowingDefense: number;

  @Field({ leaderboard: { enabled: false } })
  eggstraterrestrial: number;

  @Field({ leaderboard: { enabled: false } })
  areaSecured: number;

  @Field({ leaderboard: { enabled: false } })
  treasureHunter: number;

  constructor(data: APIData = {}) {
    this.elfish = data.Skywarsholidayrefill;
    this.spleefVictor = data.Duelsspleefvictor;
    this.willItHatch = data.Bedwarswillithatch;
    this.bloodhound = data.Skywarsbloodhound;
    this.quakeVictor = data.Duelsquakevictor;
    this.eatThis = data.Bedwarseatthis;
    this.suitUp = data.Woolctwkit;
    this.feelingLight = data.Duelsboost;
    this.brightAndEarly = data.Skywarsbrightandearly;
    this.bloodHealing = data.Woolbloodhealing;
    this.aLongWayDown = data.Skywarsvoidkill;
    this.shiny = data.Bedwarsdiamond;
    this.flowingDefense = data.Bedwarsflowingdefense;
    this.eggstraterrestrial = data.Duelsfarmerkit;
    this.areaSecured = data.Wwplacewool;
    this.treasureHunter = data.Skywarsopenchests;
  }
}

export class BingoClassicEasy2026 {
  @Field({ leaderboard: { enabled: false } })
  countingDown: number;

  @Field({ leaderboard: { enabled: false } })
  aDashingFellow: number;

  @Field({ leaderboard: { enabled: false } })
  itFollows: number;

  @Field({ leaderboard: { enabled: false } })
  prepTime: number;

  @Field({ leaderboard: { enabled: false } })
  poweringUp: number;

  @Field({ leaderboard: { enabled: false } })
  braiiiins: number;

  @Field({ leaderboard: { enabled: false } })
  explosiveEnding: number;

  @Field({ leaderboard: { enabled: false } })
  freeFood: number;

  @Field({ leaderboard: { enabled: false } })
  nowhereToHide: number;

  @Field({ leaderboard: { enabled: false } })
  leafMeAlone: number;

  @Field({ leaderboard: { enabled: false } })
  hotSpell: number;

  @Field({ leaderboard: { enabled: false } })
  mutant: number;

  @Field({ leaderboard: { enabled: false } })
  forTheTeam: number;

  @Field({ leaderboard: { enabled: false } })
  witheringHeights: number;

  @Field({ leaderboard: { enabled: false } })
  youreIt: number;

  @Field({ leaderboard: { enabled: false } })
  tooStronk: number;

  constructor(data: APIData = {}) {
    this.countingDown = data.Blitzcountingdown;
    this.aDashingFellow = data.Quakedash;
    this.itFollows = data.Tkritfollows;
    this.prepTime = data.Vampzprep;
    this.poweringUp = data.Pbpowerup;
    this.braiiiins = data.Cvcbrains;
    this.explosiveEnding = data.Cvcthrowprojectile;
    this.freeFood = data.Megawallsskywarsfreefood;
    this.nowhereToHide = data.Smashnowheretohide;
    this.leafMeAlone = data.Tntleafmealone;
    this.hotSpell = data.Warlordshotspell;
    this.mutant = data.Tntmutant;
    this.forTheTeam = data.Warlordsfortheteam;
    this.witheringHeights = data.Megawallswitheringheights;
    this.youreIt = data.Tnttagplayer;
    this.tooStronk = data.Smashthrowoff;
  }
}

export class BingoCasualHard2026 {
  @Field({ leaderboard: { enabled: false } })
  deathDestructionDragons: number;

  @Field({ leaderboard: { enabled: false } })
  thePurger: number;

  @Field({ leaderboard: { enabled: false } })
  scaryGood: number;

  @Field({ leaderboard: { enabled: false } })
  lifeOfTheParty: number;

  @Field({ leaderboard: { enabled: false } })
  warmingUp: number;

  @Field({ leaderboard: { enabled: false } })
  undisputedMasterpiece: number;

  @Field({ leaderboard: { enabled: false } })
  caughtInTheAct: number;

  @Field({ leaderboard: { enabled: false } })
  noHelpNeeded: number;

  @Field({ leaderboard: { enabled: false } })
  bloodthirsty: number;

  @Field({ leaderboard: { enabled: false } })
  heresSteve: number;

  @Field({ leaderboard: { enabled: false } })
  shiny: number;

  @Field({ leaderboard: { enabled: false } })
  fastAndAccurate: number;

  @Field({ leaderboard: { enabled: false } })
  bossBuilder: number;

  @Field({ leaderboard: { enabled: false } })
  vengeance: number;

  @Field({ leaderboard: { enabled: false } })
  survivorStreak: number;

  @Field({ leaderboard: { enabled: false } })
  moonlitEscape: number;

  constructor(data: APIData = {}) {
    this.deathDestructionDragons = data.Arcadedragons;
    this.thePurger = data.Arcadepurger;
    this.scaryGood = data.Bbscarygood;
    this.lifeOfTheParty = data.Arcadepartystarswin;
    this.warmingUp = data.Arcadedropperwarmingup;
    this.undisputedMasterpiece = data.Bbtop3;
    this.caughtInTheAct = data.Murderkillmurdermultiple;
    this.noHelpNeeded = data.Arcadeenderspleef;
    this.bloodthirsty = data.Murderstreak;
    this.heresSteve = data.Arcadesteve;
    this.shiny = data.Mainraremythical;
    this.fastAndAccurate = data.Bbspeedfirst;
    this.bossBuilder = data.Buildbattlebossbuilder;
    this.vengeance = data.Murdervengeance;
    this.survivorStreak = data.Arcadesurvivorstreak;
    this.moonlitEscape = data.Arcademoonlitescape;
  }
}

export class BingoPvPHard2026 {
  @Field({ leaderboard: { enabled: false } })
  sneaky: number;

  @Field({ leaderboard: { enabled: false } })
  unmoving: number;

  @Field({ leaderboard: { enabled: false } })
  technicolorMurder: number;

  @Field({ leaderboard: { enabled: false } })
  cabinetOfSouls: number;

  @Field({ leaderboard: { enabled: false } })
  cleanSheet: number;

  @Field({ leaderboard: { enabled: false } })
  childsPlay: number;

  @Field({ leaderboard: { enabled: false } })
  anOffering: number;

  @Field({ leaderboard: { enabled: false } })
  giveThatBack: number;

  @Field({ leaderboard: { enabled: false } })
  prizefighter: number;

  @Field({ leaderboard: { enabled: false } })
  betterNerfThis: number;

  @Field({ leaderboard: { enabled: false } })
  immortal: number;

  @Field({ leaderboard: { enabled: false } })
  barbarian: number;

  @Field({ leaderboard: { enabled: false } })
  betterWithBuds: number;

  @Field({ leaderboard: { enabled: false } })
  renaissanceKiller: number;

  @Field({ leaderboard: { enabled: false } })
  headInTheClouds: number;

  @Field({ leaderboard: { enabled: false } })
  expensiveSlaying: number;

  constructor(data: APIData = {}) {
    this.sneaky = data.Bedwarsinvisibility;
    this.unmoving = data.Woolunmoving;
    this.technicolorMurder = data.Wooltechnicolor;
    this.cabinetOfSouls = data.Skywarscabinetofsouls;
    this.cleanSheet = data.Duelsbridgeflawless;
    this.childsPlay = data.Bedwarschildsplay;
    this.anOffering = data.Swoffering;
    this.giveThatBack = data.Woolctwcarrier;
    this.prizefighter = data.Duelsprizefighter;
    this.betterNerfThis = data.Skywarschallenge;
    this.immortal = data.Bedwarsflawless;
    this.barbarian = data.Woolbarbarian;
    this.betterWithBuds = data.Skywarsbetterwithbuds;
    this.renaissanceKiller = data.Duelshardkillsacrossmodes;
    this.headInTheClouds = data.Duelsheadintheclouds;
    this.expensiveSlaying = data.Bedwarsdiamondsword;
  }
}

export class BingoClassicHard2026 {
  @Field({ leaderboard: { enabled: false } })
  multifaceted: number;

  @Field({ leaderboard: { enabled: false } })
  unlimitedPower: number;

  @Field({ leaderboard: { enabled: false } })
  deathmatchMadness: number;

  @Field({ leaderboard: { enabled: false } })
  theEndIsNigh: number;

  @Field({ leaderboard: { enabled: false } })
  graveConsequences: number;

  @Field({ leaderboard: { enabled: false } })
  springtimeShowcase: number;

  @Field({ leaderboard: { enabled: false } })
  pursuit: number;

  @Field({ leaderboard: { enabled: false } })
  triumphant: number;

  @Field({ leaderboard: { enabled: false } })
  overkill: number;

  @Field({ leaderboard: { enabled: false } })
  tilDeathDoUsPart: number;

  @Field({ leaderboard: { enabled: false } })
  safetyIsAnIllusion: number;

  @Field({ leaderboard: { enabled: false } })
  whatsDeadIsDead: number;

  @Field({ leaderboard: { enabled: false } })
  allHallowsHavoc: number;

  @Field({ leaderboard: { enabled: false } })
  notSoClose: number;

  @Field({ leaderboard: { enabled: false } })
  catchMeIfYouCan: number;

  @Field({ leaderboard: { enabled: false } })
  soulSiphoner: number;

  constructor(data: APIData = {}) {
    this.multifaceted = data.Cvcallaround;
    this.unlimitedPower = data.Blitzstar;
    this.deathmatchMadness = data.Megawallsblitzdeathmatch;
    this.theEndIsNigh = data.Smashtheendisnigh;
    this.graveConsequences = data.Warlordsgraveconsequences;
    this.springtimeShowcase = data.Quakespringtimeshowcase;
    this.pursuit = data.Wallspursuit;
    this.triumphant = data.Tntspleeftriumphant;
    this.overkill = data.Pbnuke;
    this.tilDeathDoUsPart = data.Tnttagtildeath;
    this.safetyIsAnIllusion = data.Blitzsafetyisanillusion;
    this.whatsDeadIsDead = data.Megawallsfinal;
    this.allHallowsHavoc = data.Blitzallhallowshavoc;
    this.notSoClose = data.Smashtwolives;
    this.catchMeIfYouCan = data.Warlordscapture;
    this.soulSiphoner = data.Arenasoulsiphoner;
  }
}

export class BingoEasy {
  @Field()
  casual: BingoCasualEasy2026;

  @Field()
  pvp: BingoPvPEasy2026;

  @Field()
  classic: BingoClassicEasy2026;

  constructor(data: APIData = {}) {
    this.casual = new BingoCasualEasy2026(data.casual_easy?.objectives);
    this.pvp = new BingoPvPEasy2026(data.pvp_easy?.objectives);
    this.classic = new BingoClassicEasy2026(data.classic_easy?.objectives);
  }
}

export class BingoHard {
  @Field()
  casual: BingoCasualHard2026;

  @Field()
  pvp: BingoPvPHard2026;

  @Field()
  classic: BingoClassicHard2026;

  constructor(data: APIData = {}) {
    this.casual = new BingoCasualHard2026(data.casual_hard?.objectives);
    this.pvp = new BingoPvPHard2026(data.pvp_hard?.objectives);
    this.classic = new BingoClassicHard2026(data.classic_hard?.objectives);
  }
}

export class Bingo {
  @Field()
  easy: BingoEasy;

  @Field()
  hard: BingoHard;

  @Field()
  bucks: number;

  constructor(data: APIData = {}) {
    this.easy = new BingoEasy(data.easter?.["2026"]?.bingo);
    this.hard = new BingoHard(data.easter?.["2026"]?.bingo);
    this.bucks = data.bingo?.bucks;
  }
}
