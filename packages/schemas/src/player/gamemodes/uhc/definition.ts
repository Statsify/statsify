/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";
import { CoinsSchema, KillsStats, WinsSchema } from "../common.ts";
import { type ExtractGameModes, FormattedGame, GameModes } from "#game";
import { titleLevelFields } from "../prefix-fields.ts";
import { deepAdd } from "@statsify/math";
import { titleScores } from "./util.ts";
import { s } from "#definition/s";

export const UHC_MODES = new GameModes([
  { api: "overall" },
  { api: "solo", hypixel: "SOLO" },
  { api: "teams", hypixel: "TEAMS" },
]);

export type UHCModes = ExtractGameModes<typeof UHC_MODES>;

const level = titleLevelFields(titleScores, (level) => `§6[${level}✫]`);

const UHCModeSchema = s.object({
  wins: WinsSchema.color("§e"),
  ...KillsStats,
  headsEaten: s.number().color("§6"),
  ultimatesCrafted: s.number().color("§b"),
  extraUltimates: s.number().color("§d"),
});

export type UHCMode = s.infer<typeof UHCModeSchema>;
type UHCModeInput = s.input<typeof UHCModeSchema>;

export const UHCSchema = s
  .object({
    overall: UHCModeSchema,
    solo: UHCModeSchema,
    teams: UHCModeSchema,
    coins: CoinsSchema.color("§6"),
    level() {
      return level.level(this.score);
    },
    levelFormatted() {
      return level.levelFormatted(this.level);
    },
    nextLevelFormatted() {
      return level.nextLevelFormatted(this.level);
    },
    progression() {
      return level.progression(this.score);
    },
    score: s.number().color("§b"),
    kit: s.string().default("none"),
    title() {
      return level.title(this.score);
    },
  })
  .leaderboard((uhc) => ({ fieldName: FormattedGame.UHC, extraDisplay: uhc.levelFormatted }));

export type UHC = s.infer<typeof UHCSchema>;

function uhcMode(data: APIData, mode: string): UHCModeInput {
  const suffix = mode ? `_${mode}` : mode;

  return {
    wins: data[`wins${suffix}`],
    kills: data[`kills${suffix}`],
    deaths: data[`deaths${suffix}`],
    headsEaten: data[`heads_eaten${suffix}`],
    ultimatesCrafted: data[`ultimates_crafted${suffix}`],
    extraUltimates: data[`extra_ultimates_crafted${suffix}`],
  };
}

export function parseUHC(data: APIData = {}): s.input<typeof UHCSchema> {
  const solo = uhcMode(data, "solo");
  const teams = uhcMode(data, "");

  return {
    overall: deepAdd(
      solo,
      teams,
      uhcMode(data, "no_diamonds"),
      uhcMode(data, "vanilla_doubles"),
      uhcMode(data, "brawl"),
      uhcMode(data, "solo_brawl"),
      uhcMode(data, "duo_brawl")
    ),
    solo,
    teams,
    coins: data.coins,
    score: data.score,
    kit: data.equippedKit ?? "none",
  };
}
