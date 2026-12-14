/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { ColorCode } from "#color";
import { type NumberSchema, s } from "#definition/s";
import { ExpSchema } from "../common.ts";
import { type ExtractGameModes, FormattedGame, GameModes } from "#game";
import { ProgressionSchema, progression } from "#progression";
import { type APIData, prettify } from "@statsify/util";
import { formats } from "#definition/format";
import { getNetworkLevel } from "./util.ts";

export const GENERAL_MODES = new GameModes([{ api: "overall" }]);
export type GeneralModes = ExtractGameModes<typeof GENERAL_MODES>;

const MAX_EVENT_LEVEL = 100;

const eventSchema = (expRequirement: number, color: ColorCode) =>
  s.object({
    exp: ExpSchema.color(color),
    level() {
      return s
        .number()
        .computed(
          (exp) => Math.min(MAX_EVENT_LEVEL, Math.floor(exp / expRequirement) + 1),
          [this.exp]
        )
        .subtractInSessions()
        .default(1)
        .leaderboard(false);
    },
    progression() {
      return ProgressionSchema.computed(
        (exp, level) =>
          progression(exp % expRequirement, level >= MAX_EVENT_LEVEL ? 0 : expRequirement),
        [this.exp, this.level]
      );
    },
  });

const EVENT_SCHEMAS = {
  summer: eventSchema(25_000, "§e"),
  halloween: eventSchema(10_000, "§5"),
  christmas: eventSchema(10_000, "§c"),
  easter: eventSchema(10_000, "§b"),
};

export type Event = s.infer<typeof EVENT_SCHEMAS.summer>;
export type EventPeriod = keyof typeof EVENT_SCHEMAS;

const seasonalEvent = <const P extends EventPeriod, const Y extends number>(
  period: P,
  year: Y
) => ({
  property: `${period}${year}` as `${P}${Y}`,
  period,
  year,
});

// Oldest first, the order they're stored in
const EVENTS = [
  seasonalEvent("summer", 2022),
  seasonalEvent("halloween", 2022),
  seasonalEvent("christmas", 2022),
  seasonalEvent("easter", 2023),
  seasonalEvent("summer", 2023),
  seasonalEvent("halloween", 2023),
  seasonalEvent("christmas", 2023),
  seasonalEvent("easter", 2024),
  seasonalEvent("summer", 2024),
  seasonalEvent("halloween", 2024),
  seasonalEvent("christmas", 2024),
  seasonalEvent("easter", 2025),
  seasonalEvent("summer", 2025),
  seasonalEvent("halloween", 2025),
  seasonalEvent("christmas", 2025),
  seasonalEvent("easter", 2026),
  seasonalEvent("summer", 2026),
  seasonalEvent("halloween", 2026),
  seasonalEvent("christmas", 2026),
];

const EventsSchema = s.object({
  ...s.keyed(EVENTS, ({ period, year }) =>
    EVENT_SCHEMAS[period].leaderboard({ name: `${prettify(period)} ${year}` })
  ),
  silver: s.number().color("§7"),
});

export type Events = s.infer<typeof EventsSchema>;

export type EventType = {
  period: EventPeriod;
  year: number;
  key: Exclude<keyof Events, "silver">;
};

export const EVENT_TYPES: EventType[] = EVENTS.toReversed().map(({ property, period, year }) => ({
  period,
  year,
  key: property,
}));

interface Objective {
  property: string;
  key: string;
}

const CASUAL_EASY = [
  { property: "iSurvivedAnniversaryBingo", key: "Disasterssurvive" },
  { property: "theEvilDead", key: "Arcadeevildead" },
  { property: "festiveSpirit", key: "Bbvote" },
  { property: "goal", key: "Arcadefootballgoal" },
  { property: "nailedIt", key: "Bbguess" },
  { property: "readyAim", key: "Murderbowgold" },
  { property: "ifYouGiveAHouseACookie", key: "Housingcookie" },
  { property: "beginnerEggHunter", key: "Arcadebeginneregghunter" },
  { property: "seasonalStar", key: "Arcadeseasonalstar" },
  { property: "oneWithTheFish", key: "Maincatchfish" },
  { property: "shoppingRun", key: "Arcadeshoppingrun" },
  { property: "goldenSun", key: "Murdergoldensun" },
  { property: "readyOrNot", key: "Murderreadyornot" },
  { property: "creepShow", key: "Arcadecreepshow" },
  { property: "theThing", key: "Bbthething" },
  { property: "homeRun", key: "Arcademanywinseasy" },
] as const satisfies readonly Objective[];

const PVP_EASY = [
  { property: "elfish", key: "Skywarsholidayrefill" },
  { property: "spleefVictor", key: "Duelsspleefvictor" },
  { property: "willItHatch", key: "Bedwarswillithatch" },
  { property: "bloodhound", key: "Skywarsbloodhound" },
  { property: "quakeVictor", key: "Duelsquakevictor" },
  { property: "eatThis", key: "Bedwarseatthis" },
  { property: "suitUp", key: "Woolctwkit" },
  { property: "feelingLight", key: "Duelsboost" },
  { property: "brightAndEarly", key: "Skywarsbrightandearly" },
  { property: "bloodHealing", key: "Woolbloodhealing" },
  { property: "aLongWayDown", key: "Skywarsvoidkill" },
  { property: "shiny", key: "Bedwarsdiamond" },
  { property: "flowingDefense", key: "Bedwarsflowingdefense" },
  { property: "eggstraterrestrial", key: "Duelsfarmerkit" },
  { property: "areaSecured", key: "Wwplacewool" },
  { property: "treasureHunter", key: "Skywarsopenchests" },
] as const satisfies readonly Objective[];

const CLASSIC_EASY = [
  { property: "countingDown", key: "Blitzcountingdown" },
  { property: "aDashingFellow", key: "Quakedash" },
  { property: "itFollows", key: "Tkritfollows" },
  { property: "prepTime", key: "Vampzprep" },
  { property: "poweringUp", key: "Pbpowerup" },
  { property: "braiiiins", key: "Cvcbrains" },
  { property: "explosiveEnding", key: "Cvcthrowprojectile" },
  { property: "freeFood", key: "Megawallsskywarsfreefood" },
  { property: "nowhereToHide", key: "Smashnowheretohide" },
  { property: "leafMeAlone", key: "Tntleafmealone" },
  { property: "hotSpell", key: "Warlordshotspell" },
  { property: "mutant", key: "Tntmutant" },
  { property: "forTheTeam", key: "Warlordsfortheteam" },
  { property: "witheringHeights", key: "Megawallswitheringheights" },
  { property: "youreIt", key: "Tnttagplayer" },
  { property: "tooStronk", key: "Smashthrowoff" },
] as const satisfies readonly Objective[];

const CASUAL_HARD = [
  { property: "deathDestructionDragons", key: "Arcadedragons" },
  { property: "thePurger", key: "Arcadepurger" },
  { property: "scaryGood", key: "Bbscarygood" },
  { property: "lifeOfTheParty", key: "Arcadepartystarswin" },
  { property: "warmingUp", key: "Arcadedropperwarmingup" },
  { property: "undisputedMasterpiece", key: "Bbtop3" },
  { property: "caughtInTheAct", key: "Murderkillmurdermultiple" },
  { property: "noHelpNeeded", key: "Arcadeenderspleef" },
  { property: "bloodthirsty", key: "Murderstreak" },
  { property: "heresSteve", key: "Arcadesteve" },
  { property: "shiny", key: "Mainraremythical" },
  { property: "fastAndAccurate", key: "Bbspeedfirst" },
  { property: "bossBuilder", key: "Buildbattlebossbuilder" },
  { property: "vengeance", key: "Murdervengeance" },
  { property: "survivorStreak", key: "Arcadesurvivorstreak" },
  { property: "moonlitEscape", key: "Arcademoonlitescape" },
] as const satisfies readonly Objective[];

const PVP_HARD = [
  { property: "sneaky", key: "Bedwarsinvisibility" },
  { property: "unmoving", key: "Woolunmoving" },
  { property: "technicolorMurder", key: "Wooltechnicolor" },
  { property: "cabinetOfSouls", key: "Skywarscabinetofsouls" },
  { property: "cleanSheet", key: "Duelsbridgeflawless" },
  { property: "childsPlay", key: "Bedwarschildsplay" },
  { property: "anOffering", key: "Swoffering" },
  { property: "giveThatBack", key: "Woolctwcarrier" },
  { property: "prizefighter", key: "Duelsprizefighter" },
  { property: "betterNerfThis", key: "Skywarschallenge" },
  { property: "immortal", key: "Bedwarsflawless" },
  { property: "barbarian", key: "Woolbarbarian" },
  { property: "betterWithBuds", key: "Skywarsbetterwithbuds" },
  { property: "renaissanceKiller", key: "Duelshardkillsacrossmodes" },
  { property: "headInTheClouds", key: "Duelsheadintheclouds" },
  { property: "expensiveSlaying", key: "Bedwarsdiamondsword" },
] as const satisfies readonly Objective[];

const CLASSIC_HARD = [
  { property: "multifaceted", key: "Cvcallaround" },
  { property: "unlimitedPower", key: "Blitzstar" },
  { property: "deathmatchMadness", key: "Megawallsblitzdeathmatch" },
  { property: "theEndIsNigh", key: "Smashtheendisnigh" },
  { property: "graveConsequences", key: "Warlordsgraveconsequences" },
  { property: "springtimeShowcase", key: "Quakespringtimeshowcase" },
  { property: "pursuit", key: "Wallspursuit" },
  { property: "triumphant", key: "Tntspleeftriumphant" },
  { property: "overkill", key: "Pbnuke" },
  { property: "tilDeathDoUsPart", key: "Tnttagtildeath" },
  { property: "safetyIsAnIllusion", key: "Blitzsafetyisanillusion" },
  { property: "whatsDeadIsDead", key: "Megawallsfinal" },
  { property: "allHallowsHavoc", key: "Blitzallhallowshavoc" },
  { property: "notSoClose", key: "Smashtwolives" },
  { property: "catchMeIfYouCan", key: "Warlordscapture" },
  { property: "soulSiphoner", key: "Arenasoulsiphoner" },
] as const satisfies readonly Objective[];

const objective = () => s.number().leaderboard(false);

const BingoSchema = s.object({
  easy: s.object({
    casual: s.object(s.keyed(CASUAL_EASY, objective)),
    pvp: s.object(s.keyed(PVP_EASY, objective)),
    classic: s.object(s.keyed(CLASSIC_EASY, objective)),
  }),
  hard: s.object({
    casual: s.object(s.keyed(CASUAL_HARD, objective)),
    pvp: s.object(s.keyed(PVP_HARD, objective)),
    classic: s.object(s.keyed(CLASSIC_HARD, objective)),
  }),
  bucks: s.number(),
});

export const GeneralSchema = s
  .object({
    achievementPoints: s.number().color("§6"),
    giftsSent: s.number().color("§5"),
    karma: s.number().color("§d"),
    networkExp(): NumberSchema {
      return s
        .number()
        .format(formats.searchedAs(getNetworkLevel, getNetworkLevel))
        .leaderboard({
          fieldName: "Network Level",
          hidden: true,
          limit: Number.POSITIVE_INFINITY,
          additionalFields: [this.networkLevel],
        });
    },
    networkLevel() {
      return s
        .number()
        .computed(getNetworkLevel, [this.networkExp])
        .subtractInSessions()
        .color("§6")
        .default(1)
        .leaderboard(false);
    },
    currentRewardStreak(): NumberSchema {
      return s
        .number()
        .color("§d")
        .leaderboard({ additionalFields: [this.highestRewardStreak], limit: 50_000 });
    },
    highestRewardStreak() {
      return s
        .number()
        .leaderboard({ additionalFields: [this.currentRewardStreak], limit: 50_000 });
    },
    tournamentTributes: s.number().leaderboard({ limit: 50_000 }),
    ranksGifted: s.number().color("§5"),
    classicTokens: s
      .number()
      .leaderboard({ fieldName: "Tokens", name: "Classic Tokens", limit: 50_000 }),
    events: EventsSchema,
    bingo: BingoSchema,
  })
  .leaderboard({ fieldName: `${FormattedGame.GENERAL} -` });

export type General = s.infer<typeof GeneralSchema>;
export type Bingo = s.infer<typeof BingoSchema>;

function events(data: APIData = {}): s.input<typeof EventsSchema> {
  return {
    ...s.keyed(EVENTS, ({ period, year }) => ({
      exp: data[period]?.[year]?.levelling?.experience ?? 0,
    })),
    silver: data.silver,
  };
}

const objectives =
  (data: APIData = {}) =>
  ({ key }: Objective) =>
    data[key];

function bingo(data: APIData = {}): s.input<typeof BingoSchema> {
  const cards = data.easter?.["2026"]?.bingo ?? {};

  return {
    easy: {
      casual: s.keyed(CASUAL_EASY, objectives(cards.casual_easy?.objectives)),
      pvp: s.keyed(PVP_EASY, objectives(cards.pvp_easy?.objectives)),
      classic: s.keyed(CLASSIC_EASY, objectives(cards.classic_easy?.objectives)),
    },
    hard: {
      casual: s.keyed(CASUAL_HARD, objectives(cards.casual_hard?.objectives)),
      pvp: s.keyed(PVP_HARD, objectives(cards.pvp_hard?.objectives)),
      classic: s.keyed(CLASSIC_HARD, objectives(cards.classic_hard?.objectives)),
    },
    bucks: data.bingo?.bucks,
  };
}

export function parseGeneral(
  data: APIData = {},
  legacy: APIData = {}
): s.input<typeof GeneralSchema> {
  return {
    achievementPoints: data.achievementPoints,
    giftsSent: data.giftingMeta?.bundlesGiven,
    karma: data.karma,
    networkExp: data.networkExp || 1,
    currentRewardStreak: data.rewardScore,
    highestRewardStreak: data.rewardHighScore,
    tournamentTributes: data.tourney?.total_tributes,
    ranksGifted: data.giftingMeta?.ranksGiven,
    classicTokens: legacy.total_tokens,
    events: events(data.seasonal),
    bingo: bingo(data.seasonal),
  };
}
