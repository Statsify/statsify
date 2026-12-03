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
import { UHCMode } from "./mode.js";
import { deepAdd } from "@statsify/math";
import { getLevelIndex, titleScores } from "./util.js";
import type { APIData } from "@statsify/util";

const formatLevel = (level: number | string) => `§6[${level}✫]`;

export const UHC_MODES = new GameModes([
  { api: "overall" },
  { api: "solo", hypixel: "SOLO" },
  { api: "teams", hypixel: "TEAMS" },
] as const);

const prefixes: GamePrefix[] = titleScores.map((level) => ({
  fmt: formatLevel,
  req: level.req,
}));

export type UHCModes = ExtractGameModes<typeof UHC_MODES>;

export class UHC {
  @Field()
  overall: UHCMode;

  @Field()
  solo: UHCMode;

  @Field()
  teams: UHCMode;

  @Field({ historical: { enabled: false } })
  coins: number;

  @Field({ leaderboard: { enabled: false }, store: { default: 1 } })
  level: number;

  @Field({ store: { default: formatLevel(1) } })
  levelFormatted: string;

  @Field()
  nextLevelFormatted: string;

  @Field()
  progression: Progression;

  @Field()
  score: number;

  @Field({ store: { default: "none" } })
  kit: string;

  @Field({ store: { default: titleScores[0].title } })
  title: string;

  constructor(data: APIData) {
    this.coins = data.coins;
    this.score = data.score;

    this.kit = data.equippedKit ?? "none";

    const index = getLevelIndex(this.score);

    this.progression = createPrefixProgression(prefixes, this.score);

    this.level = index + 1;
    this.levelFormatted = formatLevel(this.level);
    this.nextLevelFormatted = formatLevel(Math.floor(this.level) + 1);
    this.title = titleScores[index].title;

    this.solo = new UHCMode(data, "solo");
    this.teams = new UHCMode(data, "");

    this.overall = deepAdd(
      this.solo,
      this.teams,
      new UHCMode(data, "no_diamonds"),
      new UHCMode(data, "vanilla_doubles"),
      new UHCMode(data, "brawl"),
      new UHCMode(data, "solo_brawl"),
      new UHCMode(data, "duo_brawl")
    );

    UHCMode.applyRatios(this.overall);
  }
}

export * from "./mode.js";
