/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import { Progression } from "#progression";
import { createPrefixProgression, defaultPrefix, getFormattedPrefix } from "#prefixes";
import { humanPrefixes, vampirePrefixes } from "./prefixes.js";
import { ratio } from "@statsify/math";
import type { APIData } from "@statsify/util";

export class VampireZHuman {
  @Field({ leaderboard: { fieldName: "Vampires Killed" } })
  kills: number;

  @Field()
  deaths: number;

  @Field()
  kdr: number;

  @Field()
  wins: number;

  @Field()
  currentPrefix: string;

  @Field()
  nextPrefix: string;

  @Field({ store: { default: defaultPrefix(humanPrefixes) } })
  naturalPrefix: string;

  @Field()
  progression: Progression;

  constructor(data: APIData, mode: string) {
    this.wins = data[`${mode}_wins`];
    this.kills = data[`${mode === "human" ? "vampire" : "human"}_kills`];
    this.deaths = data[`${mode}_deaths`];

    const prefixes = mode === "human" ? humanPrefixes : vampirePrefixes;
    const score = mode === "human" ? this.wins : data["human_kills"];

    this.currentPrefix = getFormattedPrefix({ prefixes, score });

    this.naturalPrefix = getFormattedPrefix({
      prefixes,
      score,
      trueScore: true,
      abbreviation: false,
    });

    this.nextPrefix = getFormattedPrefix({
      prefixes,
      score,
      skip: true,
    });

    this.progression = createPrefixProgression(prefixes, score);

    VampireZHuman.applyRatios(this);
  }

  static applyRatios(data: VampireZHuman) {
    data.kdr = ratio(data.kills, data.deaths);
  }
}

export class VampireZVampire extends VampireZHuman {
  @Field({ leaderboard: { fieldName: "Humans Killed" } })
  declare kills: number;
}
