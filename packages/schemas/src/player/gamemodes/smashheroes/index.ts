/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type ExtractGameModes, GameModes } from "#game";
import { Field } from "#metadata";
import { SmashHeroesKit, SmashHeroesMode } from "./mode.js";
import type { APIData } from "@statsify/util";

const formatLevel = (level: number) => `§b${level}§6✶`;

export const SMASH_HEROES_MODES = new GameModes([
  { api: "overall" },
  { api: "solo", hypixel: "solo_normal" },
  { api: "doubles", hypixel: "2v2_normal" },
  { api: "teams", hypixel: "teams_normal" },
  { api: "botmon" },
  { api: "bulk" },
  { api: "cakeMonster" },
  { api: "cryomancer" },
  { api: "generalCluck" },
  { api: "greenHood" },
  { api: "karakot" },
  { api: "marauder" },
  { api: "pug" },
  { api: "sanic" },
  { api: "sergeantShield" },
  { api: "shoop" },
  { api: "skullfire" },
  { api: "spooderman" },
  { api: "tinman" },
  { api: "voidCrawler" },

  { hypixel: "1v1_normal", formatted: "1v1" },
  { hypixel: "friends_normal", formatted: "Friends" },
] as const);

export type SmashHeroesModes = ExtractGameModes<typeof SMASH_HEROES_MODES>;

const SmashHeroesClass: Partial<Record<string, string>> = {
  BOTMUN: "Botmon",
  CAKE_MONSTER: "Cake Monster",
  DUSK_CRAWLER: "Void Crawler",
  FROSTY: "Cryomancer",
  GENERAL_CLUCK: "General Cluck",
  GOKU: "Karakot",
  GREEN_HOOD: "Green Hood",
  MARAUDER: "Marauder",
  PUG: "Pug",
  SANIC: "Sanic",
  SERGEANT_SHIELD: "Sgt. Shield",
  SHOOP_DA_WHOOP: "Shoop",
  SKULLFIRE: "Skullfire",
  SPODERMAN: "Spooderman",
  THE_BULK: "Bulk",
  TINMAN: "Tinman",
};

export class SmashHeroes {
  @Field()
  overall: SmashHeroesMode;

  @Field()
  solo: SmashHeroesMode;

  @Field()
  doubles: SmashHeroesMode;

  @Field()
  teams: SmashHeroesMode;

  @Field()
  coins: number;

  @Field({ leaderboard: { enabled: false } })
  level: number;

  @Field({ store: { default: formatLevel(0) } })
  levelFormatted: string;

  @Field({ store: { default: "none" } })
  kit: string;

  @Field()
  cakeMonster: SmashHeroesKit;

  @Field()
  generalCluck: SmashHeroesKit;

  @Field()
  tinman: SmashHeroesKit;

  @Field()
  spooderman: SmashHeroesKit;

  @Field()
  skullfire: SmashHeroesKit;

  @Field()
  karakot: SmashHeroesKit;

  @Field()
  bulk: SmashHeroesKit;

  @Field()
  botmon: SmashHeroesKit;

  @Field()
  sanic: SmashHeroesKit;

  @Field()
  marauder: SmashHeroesKit;

  @Field()
  voidCrawler: SmashHeroesKit;

  @Field()
  pug: SmashHeroesKit;

  @Field()
  sergeantShield: SmashHeroesKit;

  @Field()
  cryomancer: SmashHeroesKit;

  @Field()
  shoop: SmashHeroesKit;

  @Field()
  greenHood: SmashHeroesKit;

  constructor(data: APIData) {
    this.overall = new SmashHeroesMode(data, "");
    this.solo = new SmashHeroesMode(data, "normal");
    this.doubles = new SmashHeroesMode(data, "2v2");
    this.teams = new SmashHeroesMode(data, "teams");

    this.botmon = new SmashHeroesKit("BOTMUN", data.class_stats);
    this.bulk = new SmashHeroesKit("THE_BULK", data.class_stats);
    this.cakeMonster = new SmashHeroesKit("CAKE_MONSTER", data.class_stats);
    this.cryomancer = new SmashHeroesKit("FROSTY", data.class_stats);
    this.generalCluck = new SmashHeroesKit("GENERAL_CLUCK", data.class_stats);
    this.greenHood = new SmashHeroesKit("GREEN_HOOD", data.class_stats);
    this.karakot = new SmashHeroesKit("GOKU", data.class_stats);
    this.marauder = new SmashHeroesKit("MARAUDER", data.class_stats);
    this.pug = new SmashHeroesKit("PUG", data.class_stats);
    this.sanic = new SmashHeroesKit("SANIC", data.class_stats);
    this.sergeantShield = new SmashHeroesKit("SERGEANT_SHIELD", data.class_stats);
    this.shoop = new SmashHeroesKit("SHOOP_DA_WHOOP", data.class_stats);
    this.skullfire = new SmashHeroesKit("SKULLFIRE", data.class_stats);
    this.spooderman = new SmashHeroesKit("SPODERMAN", data.class_stats);
    this.tinman = new SmashHeroesKit("TINMAN", data.class_stats);
    this.voidCrawler = new SmashHeroesKit("DUSK_CRAWLER", data.class_stats);

    this.coins = data.coins;
    this.level = data.smashLevel;
    this.kit = SmashHeroesClass[data.active_class] ?? "none";
    // oxlint-disable-next-line no-unnecessary-condition -- undefined when Hypixel omits it
    this.levelFormatted = formatLevel(this.level ?? 0);
  }
}

export * from "./mode.js";
