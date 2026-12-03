/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import { deepAdd, ratio } from "@statsify/math";
import type { APIData } from "@statsify/util";

export class BedWarsModeItemsCollected {
  @Field({ leaderboard: { limit: 10_000 } })
  iron: number;

  @Field({ leaderboard: { limit: 10_000 } })
  gold: number;

  @Field({ leaderboard: { limit: 10_000 } })
  diamond: number;

  @Field({ leaderboard: { limit: 10_000 } })
  emerald: number;

  constructor(data: APIData, mode: string) {
    this.iron = data[`${mode}iron_resources_collected_bedwars`];
    this.gold = data[`${mode}gold_resources_collected_bedwars`];
    this.diamond = data[`${mode}diamond_resources_collected_bedwars`];
    this.emerald = data[`${mode}emerald_resources_collected_bedwars`];
  }
}

export class BedWarsMode {
  @Field({ leaderboard: { limit: 50_000 } })
  winstreak: number;

  @Field()
  gamesPlayed: number;

  @Field({})
  wins: number;

  @Field({})
  losses: number;

  @Field()
  wlr: number;

  @Field()
  kills: number;

  @Field()
  deaths: number;

  @Field()
  kdr: number;

  @Field()
  finalKills: number;

  @Field()
  finalDeaths: number;

  @Field()
  fkdr: number;

  @Field()
  bedsBroken: number;

  @Field()
  bedsLost: number;

  @Field()
  bblr: number;

  @Field()
  itemsCollected: BedWarsModeItemsCollected;

  constructor(data: APIData, mode: string) {
    mode = mode ? `${mode}_` : mode;

    this.winstreak = data[`${mode}winstreak`];
    this.gamesPlayed = data[`${mode}games_played_bedwars`];
    this.kills = data[`${mode}kills_bedwars`];
    this.deaths = data[`${mode}deaths_bedwars`];
    this.wins = data[`${mode}wins_bedwars`];
    this.losses = data[`${mode}losses_bedwars`];
    this.finalKills = data[`${mode}final_kills_bedwars`];
    this.finalDeaths = data[`${mode}final_deaths_bedwars`];
    this.bedsBroken = data[`${mode}beds_broken_bedwars`];
    this.bedsLost = data[`${mode}beds_lost_bedwars`];

    this.itemsCollected = new BedWarsModeItemsCollected(data, mode);

    BedWarsMode.applyRatios(this);
  }

  static applyRatios(data: BedWarsMode) {
    data.wlr = ratio(data.wins, data.losses);
    data.kdr = ratio(data.kills, data.deaths);
    data.fkdr = ratio(data.finalKills, data.finalDeaths);
    data.bblr = ratio(data.bedsBroken, data.bedsLost);
  }
}

export class CoreBedWarsMode extends BedWarsMode {
  @Field({ leaderboard: { enabled: false } })
  public declare winstreak: number;
}

export class DreamsBedWarsMode extends BedWarsMode {
  @Field({ leaderboard: { enabled: false } })
  public declare winstreak: number;

  static new(data: APIData, mode: string) {
    const stats = deepAdd(
      new BedWarsMode(data, `eight_two_${mode}`),
      new BedWarsMode(data, `four_four_${mode}`),
    );

    BedWarsMode.applyRatios(stats);
    stats.winstreak = 0;
    return stats;
  }
}

export class BedWarsModeChallenges {
  @Field({ leaderboard: { enabled: false } })
  uniqueChallenges?: number;

  @Field()
  totalChallenges?: number;

  @Field()
  renegade: number;

  @Field()
  warmonger: number;

  @Field()
  selfish: number;

  @Field()
  minimumWage: number;

  @Field()
  assassin: number;

  @Field()
  regularShopper: number;

  @Field()
  invisibleShop: number;

  @Field()
  collector: number;

  @Field()
  woodworker: number;

  @Field()
  bridgingForDummies: number;

  @Field()
  toxicRain: number;

  @Field()
  defuser: number;

  @Field()
  miningFatigue: number;

  @Field({ leaderboard: { fieldName: "Ultimate UHC" } })
  ultimateUHC: number;

  @Field()
  sleightOfHand: number;

  @Field()
  weightedItems: number;

  @Field()
  socialDistancing: number;

  @Field()
  swordless: number;

  @Field()
  marksman: number;

  @Field()
  patriot: number;

  @Field()
  stamina: number;

  @Field()
  oldMan: number;

  @Field()
  cappedResources: number;

  @Field()
  redLightGreenLight: number;

  @Field()
  slowReflexes: number;

  @Field()
  pacifist: number;

  @Field()
  masterAssassin: number;

  @Field()
  standingTall: number;

  @Field()
  protectThePresident: number;

  @Field({ leaderboard: { fieldName: "Can't Touch This" } })
  cantTouchThis: number;

  @Field()
  woolWarrior: number;

  @Field()
  anchor: number;

  @Field()
  noDreaming: number;

  @Field()
  quickMaths: number;

  @Field()
  blockrepellentBeds: number;

  @Field()
  midnight: number;

  @Field({ leaderboard: { fieldName: "Beds & Bloodlust" } })
  bedsAndBloodlust: number;

  @Field({ leaderboard: { fieldName: "Beg & Barter" } })
  begAndBarter: number;

  @Field({ leaderboard: { fieldName: "Halved & Doubled" } })
  halvedAndDoubled: number;

  constructor(data: APIData) {
    this.uniqueChallenges = data.bw_unique_challenges_completed;
    this.totalChallenges = data.total_challenges_completed;

    this.renegade = data.bw_challenge_no_team_upgrades;
    this.warmonger = data.bw_challenge_no_utilities;
    this.selfish = data.bw_challenge_selfish;
    this.minimumWage = data.bw_challenge_slow_generator;
    this.assassin = data.bw_challenge_assassin;
    this.regularShopper = data.bw_challenge_reset_armor;
    this.invisibleShop = data.bw_challenge_invisible_shop;
    this.collector = data.bw_challenge_collector;
    this.woodworker = data.bw_challenge_woodworker;
    this.bridgingForDummies = data.bw_challenge_sponge;
    this.toxicRain = data.bw_challenge_toxic_rain;
    this.defuser = data.bw_challenge_defuser;
    this.miningFatigue = data.bw_challenge_mining_fatigue;
    this.ultimateUHC = data.bw_challenge_no_healing;
    this.sleightOfHand = data.bw_challenge_hotbar;
    this.weightedItems = data.bw_challenge_weighted_items;
    this.socialDistancing = data.bw_challenge_knockback_stick_only;
    this.swordless = data.bw_challenge_no_swords;
    this.marksman = data.bw_challenge_archer_only;
    this.patriot = data.bw_challenge_patriot;
    this.stamina = data.bw_challenge_stamina;
    this.oldMan = data.bw_challenge_no_sprint;
    this.cappedResources = data.bw_challenge_capped_resources;
    this.redLightGreenLight = data.bw_challenge_stop_light;
    this.slowReflexes = data.bw_challenge_delayed_hitting;
    this.pacifist = data.bw_challenge_no_hitting;
    this.masterAssassin = data.bw_challenge_master_assassin;
    this.standingTall = data.bw_challenge_no_shift;
    this.protectThePresident = data.bw_challenge_protect_the_president;
    this.cantTouchThis = data.bw_challenge_cant_touch_this;

    // Challenges from Dreamfest update
    this.woolWarrior = data.bw_challenge_wool_warrior;
    this.anchor = data.bw_challenge_anchor;
    this.noDreaming = data.bw_challenge_no_dreaming;
    this.quickMaths = data.bw_challenge_quick_maths;
    this.blockrepellentBeds = data.bw_challenge_block_repellent_beds;

    // TODO(jacobk999): these fields are unconfirmed
    this.midnight = data.bw_challenge_midnight;
    this.bedsAndBloodlust = data.bw_challenge_beds_and_bloodlust;
    this.begAndBarter = data.bw_challenge_beg_and_barter;
    this.halvedAndDoubled = data.bw_challenge_halved_and_doubled;
  }
}
