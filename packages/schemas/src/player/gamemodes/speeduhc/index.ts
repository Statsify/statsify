/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type ExtractGameModes, GameModes } from "#game";
import { Field } from "#metadata";
import { GamePrefix, createPrefixProgression } from "#prefixes";
import { Progression } from "#progression";
import { SpeedUHCMastery } from "./mastery.js";
import { SpeedUHCMode } from "./mode.js";
import { getLevelIndex, titleScores } from "./util.js";
import type { APIData } from "@statsify/util";

const formatLevel = (level: number | string) => `§d[${level}❋]`;

export const SPEED_UHC_MODES = new GameModes([
  { api: "overall" },
  { api: "solo", hypixel: "solo_normal" },
  { api: "teams", hypixel: "team_normal" },
  { api: "wildSpecialist" },
  { api: "guardian" },
  { api: "sniper" },
  { api: "berserk" },
  { api: "masterBaker" },
  { api: "invigorate" },
  { api: "huntsman" },
  { api: "fortune" },
  { api: "vampirism" },
] as const);

const prefixes: GamePrefix[] = titleScores.map((level) => ({
  fmt: formatLevel,
  req: level.req,
}));

export type SpeedUHCModes = ExtractGameModes<typeof SPEED_UHC_MODES>;

export class SpeedUHC {
  @Field()
  overall: SpeedUHCMode;

  @Field()
  solo: SpeedUHCMode;

  @Field()
  teams: SpeedUHCMode;

  @Field({ historical: { enabled: false } })
  coins: number;

  @Field()
  score: number;

  @Field({ store: { default: "none" } })
  activeMastery: string;

  @Field({ store: { default: 1 }, leaderboard: { enabled: false } })
  level: number;

  @Field({ store: { default: formatLevel(1) } })
  levelFormatted: string;

  @Field()
  nextLevelFormatted: string;

  @Field()
  progression: Progression;

  @Field({ store: { default: titleScores[0].title } })
  title: string;

  @Field()
  wildSpecialist: SpeedUHCMastery;

  @Field()
  guardian: SpeedUHCMastery;

  @Field()
  sniper: SpeedUHCMastery;

  @Field()
  berserk: SpeedUHCMastery;

  @Field()
  masterBaker: SpeedUHCMastery;

  @Field()
  invigorate: SpeedUHCMastery;

  @Field()
  huntsman: SpeedUHCMastery;

  @Field()
  fortune: SpeedUHCMastery;

  @Field()
  vampirism: SpeedUHCMastery;

  constructor(data: APIData) {
    this.coins = data.coins;
    this.score = data.score;
    this.activeMastery = (data.activeMasterPerk ?? "none").replace("mastery_", "");

    this.overall = new SpeedUHCMode(data, "");
    this.solo = new SpeedUHCMode(data, "solo");
    this.teams = new SpeedUHCMode(data, "team");

    this.wildSpecialist = new SpeedUHCMastery(data, "wild_specialist");
    this.guardian = new SpeedUHCMastery(data, "guardian");
    this.sniper = new SpeedUHCMastery(data, "sniper");
    this.berserk = new SpeedUHCMastery(data, "berserk");
    this.masterBaker = new SpeedUHCMastery(data, "master_baker");
    this.invigorate = new SpeedUHCMastery(data, "invigorate");
    this.huntsman = new SpeedUHCMastery(data, "huntsman");
    this.fortune = new SpeedUHCMastery(data, "fortune");
    this.vampirism = new SpeedUHCMastery(data, "vampirism");

    const index = getLevelIndex(this.score);

    this.level = index + 1;
    this.levelFormatted = formatLevel(this.level);
    this.nextLevelFormatted = formatLevel(Math.floor(this.level) + 1);

    this.progression = createPrefixProgression(prefixes, this.score);

    this.title = titleScores[index].title;
  }
}

export * from "./mastery.js";
export * from "./mode.js";
