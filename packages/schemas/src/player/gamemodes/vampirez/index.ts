/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type ExtractGameModes, GameModes } from "#game";
import { Field } from "#metadata";
import { VampireZHuman, VampireZVampire } from "./life.js";
import { add } from "@statsify/math";
import type { APIData } from "@statsify/util";

export const VAMPIREZ_MODES = new GameModes([{ api: "human" }, { api: "vampire" }] as const);
export type VampireZModes = ExtractGameModes<typeof VAMPIREZ_MODES>;

export class VampireZ {
  @Field({ historical: { enabled: false } })
  coins: number;

  @Field({ historical: { enabled: false } })
  tokens: number;

  @Field()
  overallWins: number;

  @Field({ historical: { enabled: false } })
  mostVampireKills: number;

  @Field()
  zombieKills: number;

  @Field({
    leaderboard: {
      extraDisplay: "stats.vampirez.human.naturalPrefix",
      fieldName: "Human -",
    },
  })
  human: VampireZHuman;

  @Field({
    leaderboard: {
      extraDisplay: "stats.vampirez.vampire.naturalPrefix",
      fieldName: "Vampire -",
    },
  })
  vampire: VampireZVampire;

  constructor(data: APIData, legacy: APIData) {
    this.coins = data.coins;
    this.tokens = legacy.vampirez_tokens;

    this.mostVampireKills = data.most_vampire_kills_new;
    this.zombieKills = data.zombie_kills;

    this.human = new VampireZHuman(data, "human");
    this.vampire = new VampireZVampire(data, "vampire");

    this.overallWins = add(this.human.wins, this.vampire.wins);
  }
}

export * from "./life.js";
