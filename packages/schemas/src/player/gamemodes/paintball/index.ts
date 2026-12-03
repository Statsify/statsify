/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type ExtractGameModes, GameModes } from "#game";
import { Field } from "#metadata";
import {
  GamePrefix,
  createPrefixProgression,
  defaultPrefix,
  getFormattedPrefix,
} from "#prefixes";
import { PaintballPerks } from "./perks.js";
import { Progression } from "#progression";
import { ratio } from "@statsify/math";
import type { APIData } from "@statsify/util";

export const PAINTBALL_MODES = new GameModes([{ api: "overall" }] as const);

export type PaintballModes = ExtractGameModes<typeof PAINTBALL_MODES>;

const prefixes: GamePrefix[] = [
  { fmt: (n) => `§8[${n}]`, req: 0 },
  { fmt: (n) => `§7[${n}]`, req: 1000 },
  { fmt: (n) => `§f[${n}]`, req: 2500 },
  { fmt: (n) => `§2[${n}]`, req: 5000 },
  { fmt: (n) => `§e[${n}]`, req: 10_000 },
  { fmt: (n) => `§a[${n}]`, req: 20_000 },
  { fmt: (n) => `§9[${n}]`, req: 50_000 },
  { fmt: (n) => `§b[${n}]`, req: 75_000 },
  { fmt: (n) => `§d[${n}]`, req: 100_000 },
  { fmt: (n) => `§5[${n}]`, req: 200_000 },
  { fmt: (n) => `§c[${n}]`, req: 500_000 },
  { fmt: (n) => `§6[${n}]`, req: 1_000_000 },
];

export class Paintball {
  @Field({ historical: { enabled: false } })
  coins: number;

  @Field({ leaderboard: { enabled: false } })
  forcefieldTime: number;

  @Field()
  kills: number;

  @Field()
  deaths: number;

  @Field()
  killstreaks: number;

  @Field({ leaderboard: { enabled: false } })
  shotsFired: number;

  @Field({ store: { default: "none" } })
  hat: string;

  @Field()
  wins: number;

  @Field()
  kdr: number;

  @Field({ leaderboard: { enabled: false } })
  shotAccuracy: number;

  @Field()
  perks: PaintballPerks;

  @Field({ historical: { enabled: false } })
  tokens: number;

  @Field()
  progression: Progression;

  @Field()
  currentPrefix: string;

  @Field({ store: { default: defaultPrefix(prefixes) } })
  naturalPrefix: string;

  @Field()
  nextPrefix: string;

  constructor(data: APIData, legacy: APIData) {
    this.coins = data.coins;
    this.forcefieldTime = (data.forcefieldTime ?? 0) * 1000;
    this.kills = data.kills;
    this.deaths = data.deaths;
    this.killstreaks = data.killstreaks;
    this.shotsFired = data.shots_fired;
    this.wins = data.wins;
    this.hat = data.hat;
    this.kdr = ratio(this.kills, this.deaths);
    this.shotAccuracy = ratio(this.kills, this.shotsFired, 100);
    this.perks = new PaintballPerks(data);
    this.tokens = legacy.paintball_tokens;

    const score = this.kills;

    this.currentPrefix = getFormattedPrefix({ prefixes, score });

    this.naturalPrefix = getFormattedPrefix({
      prefixes,
      score,
      trueScore: true,
    });

    this.nextPrefix = getFormattedPrefix({
      prefixes,
      score,
      skip: true,
    });

    this.progression = createPrefixProgression(prefixes, score);
  }
}

export * from "./perks.js";
