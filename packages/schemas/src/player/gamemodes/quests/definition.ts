/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type APIData, removeFormatting } from "@statsify/util";
import { type NumberSchema, type ObjectSchema, type Refs, s } from "#definition/s";
import { type ExtractGameModes, FormattedGame, GameModes } from "#game";
import { addDays, startOfDay, startOfMonth, startOfWeek, startOfYear } from "date-fns";
import { add } from "@statsify/math";
import { tz } from "@date-fns/tz";

export const QUEST_MODES = new GameModes([
  { api: "overall" },
  { api: "ARCADE", formatted: removeFormatting(FormattedGame.ARCADE) },
  { api: "ARENA_BRAWL", formatted: removeFormatting(FormattedGame.ARENA_BRAWL) },
  { api: "BEDWARS", formatted: removeFormatting(FormattedGame.BEDWARS) },
  { api: "BLITZSG", formatted: removeFormatting(FormattedGame.BLITZSG) },
  { api: "BUILD_BATTLE", formatted: removeFormatting(FormattedGame.BUILD_BATTLE) },
  { api: "DUELS", formatted: removeFormatting(FormattedGame.DUELS) },
  { api: "COPS_AND_CRIMS", formatted: removeFormatting(FormattedGame.COPS_AND_CRIMS) },
  { api: "MEGAWALLS", formatted: removeFormatting(FormattedGame.MEGAWALLS) },
  { api: "MURDER_MYSTERY", formatted: removeFormatting(FormattedGame.MURDER_MYSTERY) },
  { api: "PAINTBALL", formatted: removeFormatting(FormattedGame.PAINTBALL) },
  { api: "PIT", formatted: removeFormatting(FormattedGame.PIT) },
  { api: "QUAKE", formatted: removeFormatting(FormattedGame.QUAKE) },
  { api: "SKYWARS", formatted: removeFormatting(FormattedGame.SKYWARS) },
  { api: "SMASH_HEROES", formatted: removeFormatting(FormattedGame.SMASH_HEROES) },
  { api: "SPEED_UHC", formatted: removeFormatting(FormattedGame.SPEED_UHC) },
  { api: "TNT_GAMES", formatted: removeFormatting(FormattedGame.TNT_GAMES) },
  { api: "TURBO_KART_RACERS", formatted: removeFormatting(FormattedGame.TURBO_KART_RACERS) },
  { api: "UHC", formatted: removeFormatting(FormattedGame.UHC) },
  { api: "VAMPIREZ", formatted: removeFormatting(FormattedGame.VAMPIREZ) },
  { api: "WALLS", formatted: removeFormatting(FormattedGame.WALLS) },
  { api: "WARLORDS", formatted: removeFormatting(FormattedGame.WARLORDS) },
  { api: "WOOLGAMES", formatted: removeFormatting(FormattedGame.WOOLGAMES) },
]);

export type QuestModes = ExtractGameModes<typeof QUEST_MODES>;

export const QuestTime = {
  Daily: 0,
  Weekly: 1,
  Monthly: 2,
  Overall: 3,
} as const;

export type QuestTime = (typeof QuestTime)[keyof typeof QuestTime];

export const HYPIXEL_TIME_ZONE = tz("America/New_York");

// Weekly quests reset at midnight on Friday, New York time
export const getWeeklyQuestReset = (now = Date.now()) =>
  startOfWeek(now, { weekStartsOn: 5, in: HYPIXEL_TIME_ZONE });

type QuestResets = Record<Exclude<QuestTime, typeof QuestTime.Overall>, number> & {
  yearly: number;
  expiresAt: number;
};

let questResets: QuestResets | undefined;

const getQuestResets = (): QuestResets => {
  const now = Date.now();
  if (questResets && now < questResets.expiresAt) return questResets;

  const day = startOfDay(now, { in: HYPIXEL_TIME_ZONE });

  questResets = {
    [QuestTime.Daily]: day.getTime(),
    [QuestTime.Weekly]: getWeeklyQuestReset(now).getTime(),
    [QuestTime.Monthly]: startOfMonth(now, { in: HYPIXEL_TIME_ZONE }).getTime(),
    yearly: startOfYear(now, { in: HYPIXEL_TIME_ZONE }).getTime(),
    expiresAt: addDays(day, 1).getTime(),
  };

  return questResets;
};

interface QuestData {
  completions?: { time: number }[];
}

const getQuestCountSince = (millis: number, quest?: QuestData) =>
  quest?.completions?.filter((ms) => ms.time >= millis).length ?? 0;

const getQuestCountDuring = (time: QuestTime, quest?: QuestData) =>
  time === QuestTime.Overall
    ? (quest?.completions?.length ?? 0)
    : getQuestCountSince(getQuestResets()[time], quest);

interface QuestNames {
  fieldName?: string;
  name?: string;
}

interface Quest extends QuestNames {
  property: string;
  key: string;
  // Only the overall count is ranked
  overall?: QuestNames;
}

type QuestList = readonly Quest[];

interface GameQuests {
  game: keyof typeof FormattedGame;
  daily: QuestList;
  weekly: QuestList;
  monthly?: QuestList;
}

const QUESTS = [
  {
    game: "ARCADE",
    daily: [
      { property: "gamer", key: "arcade_gamer" },
      { property: "winner", key: "arcade_winner" },
    ],
    weekly: [{ property: "specialist", key: "arcade_specialist" }],
  },
  {
    game: "ARENA_BRAWL",
    daily: [
      { property: "kills", key: "arena_daily_kills" },
      { property: "wins", key: "arena_daily_wins" },
      {
        property: "playArenaDaily",
        key: "arena_daily_play",
        fieldName: "Play Arena",
        overall: { fieldName: "Play Arena (Daily)" },
      },
    ],
    weekly: [
      {
        property: "playArenaWeekly",
        key: "arena_weekly_play",
        fieldName: "Play Arena",
        overall: { fieldName: "Play Arena (Weekly)" },
      },
    ],
  },
  {
    game: "BEDWARS",
    daily: [
      { property: "firstWinOfTheDay", key: "bedwars_daily_win" },
      { property: "oneMoreGame", key: "bedwars_daily_one_more", name: "One More Game!" },
      { property: "painsomnia", key: "bedwars_daily_bed_breaker" },
      { property: "headHunter", key: "bedwars_daily_final_killer" },
    ],
    weekly: [
      { property: "bedRemovalCo", key: "bedwars_weekly_bed_elims", name: "Bed Removal Co." },
      { property: "sleepTight", key: "bedwars_weekly_dream_win", name: "Sleep Tight." },
      { property: "challenger", key: "bedwars_weekly_challenges_win" },
      { property: "finishingTheJob", key: "bedwars_weekly_final_killer" },
    ],
  },
  {
    game: "BLITZSG",
    daily: [
      { property: "gameOfTheDay", key: "blitz_game_of_the_day" },
      { property: "winNormal", key: "blitz_win" },
      { property: "chestLooter", key: "blitz_loot_chest_daily" },
      { property: "kills", key: "blitz_kills" },
    ],
    weekly: [
      { property: "master", key: "blitz_weekly_master" },
      { property: "expert", key: "blitz_loot_chest_weekly" },
    ],
  },
  {
    game: "BUILD_BATTLE",
    daily: [
      { property: "player", key: "build_battle_player" },
      { property: "winner", key: "build_battle_winner" },
    ],
    weekly: [{ property: "masterArchitect", key: "build_battle_weekly" }],
  },
  {
    game: "DUELS",
    daily: [
      { property: "player", key: "duels_player" },
      { property: "kills", key: "duels_killer" },
      { property: "winner", key: "duels_winner" },
    ],
    weekly: [
      { property: "weeklyKills", key: "duels_weekly_kills" },
      { property: "weeklyWins", key: "duels_weekly_wins" },
    ],
  },
  {
    game: "COPS_AND_CRIMS",
    daily: [
      { property: "winAGame", key: "cvc_win_daily_normal", name: "Win a Game! (Defusal)" },
      {
        property: "kill15Players",
        key: "cvc_kill_daily_normal",
        fieldName: "Kill 15 Players",
        name: "Kill 15 Players! (Defusal)",
      },
      {
        property: "get300Points",
        key: "cvc_kill",
        fieldName: "Get 300 Points",
        name: "Get 300 Points! (Deathmatch)",
      },
      {
        property: "winAGameDeathmatch",
        key: "cvc_win_daily_deathmatch",
        fieldName: "Win a Game",
        name: "Win a Game! (Deathmatch)",
      },
      {
        property: "play3Games",
        key: "cvc_play_daily_gungame",
        fieldName: "Play 3 Games",
        name: "Play 3 Games! (Gun Game)",
      },
    ],
    weekly: [
      { property: "killsAndPoints", key: "cvc_kill_weekly", name: "100 Kills and 1,500 Points" },
    ],
  },
  {
    game: "MEGAWALLS",
    daily: [
      { property: "gameOfTheDay", key: "mega_walls_play" },
      { property: "win", key: "mega_walls_win" },
      { property: "kills", key: "mega_walls_kill" },
      { property: "faithful", key: "mega_walls_faithful" },
      { property: "aggressor", key: "mega_walls_aggressor" },
      { property: "defender", key: "mega_walls_defender" },
    ],
    weekly: [
      { property: "megaWaller", key: "mega_walls_weekly" },
      { property: "teamwork", key: "mega_walls_teamwork" },
    ],
  },
  {
    game: "MURDER_MYSTERY",
    daily: [
      { property: "winner", key: "mm_daily_win" },
      { property: "powerPlay", key: "mm_daily_power_play" },
      { property: "hitman", key: "mm_daily_target_kill" },
      { property: "infector", key: "mm_daily_infector" },
    ],
    weekly: [
      { property: "professional", key: "mm_weekly_murderer_kills" },
      { property: "bigWinner", key: "mm_weekly_wins" },
    ],
  },
  {
    game: "PAINTBALL",
    daily: [
      { property: "paintballer", key: "paintballer" },
      { property: "killer", key: "paintball_killer" },
    ],
    weekly: [{ property: "expert", key: "paintball_expert" }],
  },
  {
    game: "PIT",
    daily: [
      { property: "hunter", key: "pit_daily_kills" },
      { property: "contracted", key: "pit_daily_contract" },
    ],
    weekly: [{ property: "doubleUp", key: "pit_weekly_gold" }],
  },
  {
    game: "QUAKE",
    daily: [
      { property: "player", key: "quake_daily_play" },
      { property: "sniper", key: "quake_daily_kill" },
      { property: "winner", key: "quake_daily_win" },
    ],
    weekly: [{ property: "bazinga", key: "quake_weekly_play", name: "Bazinga!" }],
  },
  {
    game: "SKYWARS",
    daily: [
      { property: "miniSkyWarsWins", key: "skywars_daily_mini_win" },
      { property: "skyWarsSoloWins", key: "skywars_solo_win" },
      { property: "skyWarsDoublesWins", key: "skywars_team_win" },
      { property: "luckyBlockSkyWarsWins", key: "skywars_arcade_win" },
      { property: "megaSkyWarsKills", key: "skywars_daily_mega_kills" },
    ],
    weekly: [
      { property: "skyWarsWins", key: "skywars_weekly_wins" },
      { property: "skyWarsKills", key: "skywars_weekly_kills" },
    ],
    monthly: [{ property: "earnAnOpal", key: "skywars_monthly_earn_opals" }],
  },
  {
    game: "SMASH_HEROES",
    daily: [
      { property: "soloWin", key: "supersmash_solo_win" },
      { property: "soloKills", key: "supersmash_solo_kills" },
      { property: "teamWin", key: "supersmash_team_win" },
      { property: "teamKills", key: "supersmash_team_kills" },
    ],
    weekly: [{ property: "weeklyKills", key: "supersmash_weekly_kills" }],
  },
  {
    game: "SPEED_UHC",
    daily: [
      { property: "soloSpeedBrawler", key: "solo_brawler" },
      { property: "teamSpeedBrawler", key: "team_brawler" },
    ],
    weekly: [{ property: "madness", key: "uhc_madness" }],
  },
  {
    game: "TNT_GAMES",
    daily: [
      { property: "winner", key: "tnt_daily_win" },
      {
        property: "tntRunDaily",
        key: "tnt_tntrun_daily",
        fieldName: "TNT Run",
        overall: { fieldName: "TNT Run (Daily)" },
      },
      {
        property: "pvpRunDaily",
        key: "tnt_pvprun_daily",
        fieldName: "PVP Run",
        overall: { fieldName: "PVP Run (Daily)" },
      },
      {
        property: "bowSpleefDaily",
        key: "tnt_bowspleef_daily",
        fieldName: "Bow Spleef",
        overall: { fieldName: "Bow Spleef (Daily)" },
      },
      {
        property: "tntTagDaily",
        key: "tnt_tnttag_daily",
        fieldName: "TNT Tag",
        overall: { fieldName: "TNT Tag (Daily)" },
      },
      {
        property: "tntWizardsDaily",
        key: "tnt_wizards_daily",
        fieldName: "TNT Wizards",
        overall: { fieldName: "TNT Wizards (Daily)" },
      },
    ],
    weekly: [
      { property: "explosiveFanatic", key: "tnt_weekly_play" },
      {
        property: "tntRunWeekly",
        key: "tnt_tntrun_weekly",
        fieldName: "TNT Run",
        overall: { fieldName: "TNT Run (Weekly)" },
      },
      {
        property: "pvpRunWeekly",
        key: "tnt_pvprun_weekly",
        fieldName: "PVP Run",
        overall: { fieldName: "PVP Run (Weekly)" },
      },
      {
        property: "bowSpleefWeekly",
        key: "tnt_bowspleef_weekly",
        fieldName: "Bow Spleef",
        overall: { fieldName: "Bow Spleef (Weekly)" },
      },
      {
        property: "tntTagWeekly",
        key: "tnt_tnttag_weekly",
        fieldName: "TNT Tag",
        overall: { fieldName: "TNT Tag (Weekly)" },
      },
      {
        property: "tntWizardsWeekly",
        key: "tnt_wizards_weekly",
        fieldName: "TNT Wizards",
        overall: { fieldName: "TNT Wizards (Weekly)" },
      },
    ],
  },
  {
    game: "TURBO_KART_RACERS",
    daily: [
      { property: "blingBling", key: "gingerbread_bling_bling" },
      { property: "internationalChampionship", key: "gingerbread_maps" },
      { property: "racer", key: "gingerbread_racer" },
    ],
    weekly: [{ property: "turboKartRacers", key: "gingerbread_mastery" }],
  },
  {
    game: "UHC",
    daily: [
      { property: "teamUHCChampions", key: "uhc_team", fieldName: "Team UHC Champions" },
      { property: "soloUHCChampions", key: "uhc_solo", fieldName: "Solo UHC Champions" },
      { property: "uhcDeathmatch", key: "uhc_dm", fieldName: "UHC Deathmatch" },
    ],
    weekly: [{ property: "uhcChampions", key: "uhc_weekly", fieldName: "UHC Champions" }],
  },
  {
    game: "VAMPIREZ",
    daily: [
      { property: "vampirez", key: "vampirez_daily_play", fieldName: "VampireZ" },
      { property: "bloodDrinker", key: "vampirez_daily_kill" },
      { property: "humanKiller", key: "vampirez_daily_human_kill" },
      { property: "dailyWin", key: "vampirez_daily_win" },
    ],
    weekly: [
      { property: "vampireWinner", key: "vampirez_weekly_win" },
      { property: "vampireSlayer", key: "vampirez_weekly_kill" },
      { property: "humanSlayer", key: "vampirez_weekly_human_kill" },
    ],
  },
  {
    game: "WALLS",
    daily: [
      { property: "waller", key: "walls_daily_play" },
      { property: "kills", key: "walls_daily_kill" },
      { property: "win", key: "walls_daily_win" },
    ],
    weekly: [{ property: "wallsWeekly", key: "walls_weekly" }],
  },
  {
    game: "WARLORDS",
    daily: [
      { property: "captureTheFlag", key: "warlords_ctf" },
      { property: "teamDeathmatch", key: "warlords_tdm" },
      { property: "domination", key: "warlords_domination" },
      { property: "victorious", key: "warlords_victorious" },
      { property: "carrySecured", key: "warlords_objectives", name: "Carry, Secured!" },
    ],
    weekly: [
      { property: "dedication", key: "warlords_dedication" },
      { property: "allStar", key: "warlords_all_star" },
    ],
  },
  {
    game: "WOOLGAMES",
    daily: [
      { property: "firstPlayOfTheDay", key: "wool_wars_daily_play" },
      { property: "winnerWinnerLambDinner", key: "wool_wars_daily_wins" },
      { property: "kills", key: "wool_wars_daily_kills" },
    ],
    weekly: [
      { property: "kingOfTheHerd", key: "wool_weekly_play" },
      { property: "woolConnoisseur", key: "wool_wars_weekly_shears" },
    ],
  },
] as const;

const PERIODS = {
  daily: QuestTime.Daily,
  weekly: QuestTime.Weekly,
  monthly: QuestTime.Monthly,
  overall: QuestTime.Overall,
} as const;

type Period = keyof typeof PERIODS;
type Game = (typeof QUESTS)[number]["game"];

type QuestKey<G extends Game, P extends Period> = {
  [T in Exclude<Period, "overall">]: P extends "overall" | T
    ? Extract<(typeof QUESTS)[number], { game: G }> extends Record<T, infer Q extends QuestList>
      ? Q[number]["property"]
      : never
    : never;
}[Exclude<Period, "overall">];

type GameQuestsSchema<G extends Game, P extends Period> = ObjectSchema<
  Record<"total" | QuestKey<G, P>, NumberSchema>
>;

type QuestsDuringSchema<P extends Period> = ObjectSchema<{ [G in Game]: GameQuestsSchema<G, P> }>;

function questsDuring({ daily, weekly, monthly = [] }: GameQuests, period: Period) {
  return period === "overall"
    ? [...daily, ...weekly, ...monthly]
    : { daily, weekly, monthly }[period];
}

const questSchema = (quest: Quest, period: Period) =>
  function (this: Refs<{ total: NumberSchema }>) {
    const names = period === "overall" && quest.overall ? quest.overall : quest;

    return s.number().leaderboard({
      enabled: period === "overall",
      limit: 10_000,
      fieldName: names.fieldName,
      name: names.name,
      additionalFields: [this.total],
    });
  };

const gameQuestsSchema = (quests: GameQuests, period: Period) =>
  s
    .object({
      total: s
        .number()
        .color("§a")
        .leaderboard({
          enabled: period === "overall",
          fieldName: `${removeFormatting(FormattedGame[quests.game])} Total`,
          name: "Total",
          limit: 50_000,
        }),
      ...s.keyed(questsDuring(quests, period), (quest) => questSchema(quest, period)),
    })
    .leaderboard({ fieldName: `${FormattedGame[quests.game]} Quests -` });

const questsDuringSchema = <P extends Period>(period: P) => {
  const games = Object.fromEntries(
    QUESTS.map((quests) => [quests.game, gameQuestsSchema(quests, period)])
  );

  return s.object(games as { [G in Game]: GameQuestsSchema<G, P> });
};

export const QuestsSchema = s
  .object({
    total: s
      .number()
      .color("§b")
      .leaderboard({ name: "Total Quests", fieldName: "Quests", limit: 50_000 }),
    yearlyTotal: s.number().leaderboard({
      name: "Yearly Quests",
      fieldName: "Quests",
      resetEvery: "year",
      limit: 50_000,
    }),
    monthlyTotal: s.number().leaderboard({
      name: "Monthly Quests",
      fieldName: "Quests",
      resetEvery: "month",
      limit: 50_000,
    }),
    weeklyTotal: s.number().leaderboard({
      name: "Weekly Quests",
      fieldName: "Quests",
      resetEvery: "friday",
      limit: 50_000,
    }),
    dailyTotal: s
      .number()
      .leaderboard({ name: "Daily Quests", fieldName: "Quests", resetEvery: "day", limit: 50_000 }),
    overall: questsDuringSchema("overall").leaderboard({ fieldName: "" }),
    monthly: questsDuringSchema("monthly"),
    weekly: questsDuringSchema("weekly"),
    daily: questsDuringSchema("daily"),
  })
  .leaderboard({ name: "", fieldName: "§eQuests§r" });

export type Quests = s.infer<typeof QuestsSchema>;

function questCountsDuring<P extends Period>(data: APIData, period: P) {
  const games = QUESTS.map((quests) => {
    const counts = s.keyed(questsDuring(quests, period), ({ key }) =>
      getQuestCountDuring(PERIODS[period], data[key])
    );

    return [quests.game, { total: add(...Object.values(counts)), ...counts }];
  });

  return Object.fromEntries(games) as s.input<QuestsDuringSchema<P>>;
}

const sumTotals = (games: Record<string, { total: number | undefined }>) =>
  add(...Object.values(games).map((game) => game.total));

export function parseQuests(data: APIData = {}): s.input<typeof QuestsSchema> {
  const weekly = questCountsDuring(data, "weekly");
  const daily = questCountsDuring(data, "daily");

  // Some quests like SkyClash and Crazy Walls aren't stored by us.
  const quests = Object.values<QuestData>(data);
  const resets = getQuestResets();

  return {
    total: add(...quests.map((quest) => quest?.completions?.length)),
    yearlyTotal: add(...quests.map((quest) => getQuestCountSince(resets.yearly, quest))),
    monthlyTotal: add(
      ...quests.map((quest) => getQuestCountSince(resets[QuestTime.Monthly], quest))
    ),
    weeklyTotal: sumTotals(weekly),
    dailyTotal: sumTotals(daily),
    overall: questCountsDuring(data, "overall"),
    monthly: questCountsDuring(data, "monthly"),
    weekly,
    daily,
  };
}
