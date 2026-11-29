/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type ColorCode,
  GAMES,
  type Game,
  cardColors,
  catalogPaths,
  statAt,
} from "@statsify/catalog";
import {
  EVENT_COLORS,
  EVENT_TYPES,
  FormattedGame,
  type GameId,
  type Player,
  type PlayerStats,
  getNetworkExp,
} from "@statsify/schemas";
import type {
  GameStatsPage,
  GameSummary,
  PlayerPage,
  StatRow,
  StatSection,
} from "@statsify/contract";
import { findScore, formatTime, winstreaksHidden } from "@statsify/util";
import { freshness } from "./cooldown.js";
import { gameName } from "./names.js";
import { GAME_PAGES, getGamePageKey, pageName } from "./game-pages/index.js";
import { read } from "./game-pages/layout.js";

// These thresholds exclude rank bonuses.
const LEVEL_MULTIPLIERS = [
  { req: 0, multiplier: 1 },
  { req: 5, multiplier: 1.5 },
  { req: 10, multiplier: 2 },
  { req: 15, multiplier: 2.5 },
  { req: 20, multiplier: 3 },
  { req: 25, multiplier: 3.5 },
  { req: 30, multiplier: 4 },
  { req: 40, multiplier: 4.5 },
  { req: 50, multiplier: 5 },
  { req: 100, multiplier: 5.5 },
  { req: 125, multiplier: 6 },
  { req: 150, multiplier: 6.5 },
  { req: 200, multiplier: 7 },
  { req: 250, multiplier: 8 },
];

export interface PlayerGuild {
  id: string;
  name: string;
  tag?: string;
  tagFormatted?: string;
  members: {
    uuid: string;
    questParticipation: number;
    daily: number;
    weekly: number;
  }[];
}

type Value = (stats: PlayerStats) => number | string | undefined;

type RowSpec =
  | string
  | {
      key: string;
      at?: string;
      label?: string;
      name?: string;
      color?: ColorCode;
      value?: Value;
      hidden?: (stats: PlayerStats) => boolean;
      // A streak or personal best does not measure session gains.
      session?: false;
    };

interface ComputedRow {
  label: string;
  color: ColorCode;
  compute: Value;
}

const isComputed = (row: RowSpec | ComputedRow): row is ComputedRow =>
  typeof row !== "string" && "compute" in row;

interface Summary {
  id: GameId;
  level?: (stats: PlayerStats) => string | undefined;
  at?: string;
  played: (stats: PlayerStats) => boolean;
  rows: (RowSpec | ComputedRow)[];
  session?: false;
}

const anyCount = (...counts: number[]) => counts.some((count) => count > 0);

const formatPlayedTime = (ms: number | undefined) =>
  ms ? formatTime(ms) : undefined;

const courseTimes = ({ parkour }: PlayerStats) =>
  Object.values(parkour).filter(
    (ms): ms is number => typeof ms === "number" && ms > 0,
  );

const GAME_SUMMARIES: Summary[] = [
  {
    id: "BEDWARS",
    level: (s) => s.bedwars.levelFormatted,
    at: "overall",
    played: ({ bedwars }) => bedwars.overall.gamesPlayed > 0,
    rows: ["wins", "finalKills", "fkdr", "bedsBroken"],
  },
  {
    id: "SKYWARS",
    level: (s) => s.skywars.levelFormatted,
    at: "overall",
    played: ({ skywars }) => skywars.overall.gamesPlayed > 0,
    rows: ["wins", "kills", "kdr", "wlr"],
  },
  {
    id: "DUELS",
    at: "overall",
    played: ({ duels: { overall } }) =>
      anyCount(overall.wins, overall.losses, overall.kills, overall.deaths),
    rows: [
      "wins",
      "kills",
      "wlr",
      {
        key: "bestWinstreak",
        hidden: ({ duels }) => winstreaksHidden(duels.overall),
        session: false,
      },
    ],
  },
  {
    id: "ARCADE",
    // Its games' wins, and the games played or deaths of the games that store
    // them, for a player who never won.
    played: ({ arcade }) =>
      anyCount(
        arcade.wins,
        arcade.bountyHunters.deaths,
        arcade.disasters.gamesPlayed,
        arcade.dropper.gamesPlayed,
        arcade.galaxyWars.deaths,
        arcade.miniWalls.deaths,
        arcade.pixelParty.overall.gamesPlayed,
        arcade.throwOut.deaths,
        arcade.zombies.overall.deaths,
      ),
    rows: [
      "wins",
      "coins",
      "coinConversions",
      { key: "wins", at: "zombies.overall", label: "zombiesWins" },
    ],
  },
  {
    id: "ARENA_BRAWL",
    level: (s) => s.arenabrawl.naturalPrefix,
    at: "overall",
    played: ({ arenabrawl: { overall } }) =>
      anyCount(overall.wins, overall.losses, overall.kills, overall.deaths),
    rows: ["wins", "kills", "kdr", "wlr"],
  },
  {
    id: "BLITZSG",
    level: (s) => s.blitzsg.naturalPrefix,
    at: "overall",
    played: ({ blitzsg: { overall } }) =>
      anyCount(overall.wins, overall.kills, overall.deaths),
    rows: ["wins", "kills", "kdr", { key: "coins", at: "" }],
  },
  {
    id: "BUILD_BATTLE",
    level: (s) => s.buildbattle.titleFormatted,
    // It stores no games played or losses, so score and correct guesses count a
    // player who never won.
    played: ({ buildbattle }) =>
      anyCount(
        buildbattle.overall.wins,
        buildbattle.score,
        buildbattle.correctGuesses,
      ),
    rows: [
      { key: "overall.wins", label: "wins" },
      "score",
      "correctGuesses",
      "votes",
    ],
  },
  {
    id: "COPS_AND_CRIMS",
    level: (s) => s.copsandcrims.levelFormatted,
    at: "overall",
    played: ({ copsandcrims: { overall } }) =>
      anyCount(overall.wins, overall.kills, overall.deaths),
    rows: ["wins", "kills", "kdr", "headshotKills"],
  },
  {
    id: "MEGAWALLS",
    at: "overall",
    played: ({ megawalls: { overall } }) =>
      anyCount(overall.wins, overall.losses, overall.kills, overall.deaths),
    rows: ["wins", "finalKills", "fkdr", "witherKills"],
  },
  {
    id: "MURDER_MYSTERY",
    at: "overall",
    played: ({ murdermystery }) => murdermystery.overall.gamesPlayed > 0,
    rows: ["wins", "kills", "murdererWins", "detectiveWins"],
  },
  {
    id: "PAINTBALL",
    level: (s) => s.paintball.naturalPrefix,
    played: ({ paintball }) =>
      anyCount(paintball.wins, paintball.kills, paintball.deaths),
    rows: ["wins", "kills", "kdr", "shotAccuracy"],
  },
  {
    id: "PIT",
    level: (s) => s.pit.levelFormatted,
    played: ({ pit }) => anyCount(pit.kills, pit.deaths),
    rows: ["kills", "deaths", "kdr", "gold"],
  },
  {
    id: "PARKOUR",
    session: false,
    played: (s) => courseTimes(s).length > 0,
    rows: [
      {
        label: "coursesCompleted",
        color: "§a",
        compute: (s) => courseTimes(s).length,
      },
      {
        label: "bestTime",
        color: "§d",
        compute: (s) =>
          formatPlayedTime(courseTimes(s).toSorted((a, b) => a - b)[0]),
      },
      {
        key: "MAIN_LOBBY",
        label: "mainLobby",
        name: FormattedGame.MAIN_LOBBY,
        color: "§3",
        value: (s) => formatPlayedTime(s.parkour.MAIN_LOBBY),
      },
      {
        label: "combinedTime",
        color: "§e",
        compute: (s) =>
          formatPlayedTime(courseTimes(s).reduce((sum, ms) => sum + ms, 0)),
      },
    ],
  },
  {
    id: "QUAKE",
    level: (s) => s.quake.naturalPrefix,
    at: "overall",
    played: ({ quake: { overall } }) =>
      anyCount(overall.wins, overall.kills, overall.deaths),
    rows: ["wins", "kills", "kdr", "headshots"],
  },
  {
    id: "SMASH_HEROES",
    level: (s) => s.smashheroes.levelFormatted,
    at: "overall",
    played: ({ smashheroes: { overall } }) =>
      anyCount(overall.wins, overall.losses, overall.kills, overall.deaths),
    rows: ["wins", "kills", "kdr", "wlr"],
  },
  {
    id: "SPEED_UHC",
    level: (s) => s.speeduhc.levelFormatted,
    at: "overall",
    played: ({ speeduhc: { overall } }) =>
      anyCount(overall.wins, overall.losses, overall.kills, overall.deaths),
    rows: ["wins", "kills", "kdr", "wlr"],
  },
  {
    id: "TNT_GAMES",
    // Only its modes store losses, kills and deaths.
    played: ({
      tntgames: { wins, tntRun, bowSpleef, pvpRun, wizards, tntTag },
    }) =>
      anyCount(
        wins,
        tntRun.losses,
        bowSpleef.losses,
        pvpRun.kills,
        pvpRun.deaths,
        wizards.kills,
        wizards.deaths,
        tntTag.kills,
        tntTag.deaths,
      ),
    rows: [
      "wins",
      "coins",
      { key: "wins", at: "tntRun", label: "tntRunWins" },
      { key: "kills", at: "wizards", label: "wizardsKills" },
    ],
  },
  {
    id: "TURBO_KART_RACERS",
    played: ({ turbokartracers }) => turbokartracers.gamesPlayed > 0,
    rows: [
      { key: "gold", label: "goldTrophies" },
      { key: "silver", label: "silverTrophies" },
      { key: "bronze", label: "bronzeTrophies" },
      "lapsCompleted",
    ],
  },
  {
    id: "UHC",
    level: (s) => s.uhc.levelFormatted,
    at: "overall",
    played: ({ uhc: { overall } }) =>
      anyCount(overall.wins, overall.kills, overall.deaths),
    rows: ["wins", "kills", "kdr", "headsEaten"],
  },
  {
    id: "VAMPIREZ",
    played: ({ vampirez: { human, vampire, zombieKills } }) =>
      anyCount(
        human.wins,
        human.kills,
        human.deaths,
        vampire.wins,
        vampire.kills,
        vampire.deaths,
        zombieKills,
      ),
    rows: [
      "overallWins",
      "zombieKills",
      { key: "mostVampireKills", session: false },
      "coins",
    ],
  },
  {
    id: "WALLS",
    level: (s) => s.walls.naturalPrefix,
    played: ({ walls }) =>
      anyCount(walls.wins, walls.losses, walls.kills, walls.deaths),
    rows: ["wins", "kills", "kdr", "wlr"],
  },
  {
    id: "WARLORDS",
    level: (s) => s.warlords.titleFormatted,
    played: ({ warlords }) => warlords.gamesPlayed > 0,
    rows: ["wins", "kills", "kdr", "wlr"],
  },
  {
    id: "WOOLGAMES",
    level: (s) => s.woolgames.levelFormatted,
    // Capture The Wool stores no games played.
    played: ({ woolgames: { woolwars, sheepwars, captureTheWool } }) =>
      anyCount(
        woolwars.overall.gamesPlayed,
        sheepwars.gamesPlayed,
        captureTheWool.wins,
        captureTheWool.losses,
        captureTheWool.kills,
        captureTheWool.deaths,
      ),
    rows: [
      "wins",
      { key: "layers", value: (s) => `§a${s.woolgames.layers}§8/§a100` },
      { key: "coins", label: "wool" },
      { key: "playtime", value: (s) => formatPlayedTime(s.woolgames.playtime) },
    ],
  },
];

function catalogGame(id: GameId): Game {
  const game = Object.values(GAMES).find((entry) => entry.id === id);
  if (!game) throw new Error(`The catalog has no ${id}`);
  return game;
}

function panelRow(
  stats: PlayerStats,
  game: Game,
  at: string,
  row: RowSpec | ComputedRow,
  session: boolean,
): StatRow | undefined {
  if (isComputed(row)) {
    const value = row.compute(stats);
    return value === undefined
      ? undefined
      : { key: row.label, value, color: row.color, leaderboard: null };
  }

  const spec: Exclude<RowSpec, string> =
    typeof row === "string" ? { key: row } : row;
  if (session && spec.session === false) return undefined;
  const place = spec.at ?? at;
  const stat = statAt(game, place, spec.key);
  const hidden = spec.hidden?.(stats) ?? false;
  const value = spec.value
    ? spec.value(stats)
    : Number(read({ stats }, stat.path));
  if (value === undefined) return undefined;

  return {
    key: spec.label ?? spec.key,
    ...(spec.name && { name: spec.name }),
    value,
    ...(hidden && { hidden }),
    ...(stat.suffix && !hidden && { suffix: stat.suffix }),
    color: spec.color ?? cardColors(game, ...(place ? [place] : []))(spec.key),
    leaderboard: stat.leaderboard && !hidden && !session ? stat.path : null,
  };
}

// Rewards can grant coins or tokens for games the player never played.
const PAYOUTS = ["coins", "tokens"];

function summarize(
  stats: PlayerStats,
  summary: Summary,
  session = false,
): GameSummary | undefined {
  if (session && summary.session === false) return undefined;
  const game = catalogGame(summary.id);

  const played = session
    ? catalogPaths(game).some((path) => {
        if (PAYOUTS.includes(path.slice(path.lastIndexOf(".") + 1)))
          return false;
        const value = read({ stats }, path);
        return typeof value === "number" && value !== 0;
      })
    : summary.played(stats);
  if (!played) return undefined;

  const rows = summary.rows.flatMap(
    (row) => panelRow(stats, game, summary.at ?? "", row, session) ?? [],
  );
  return {
    id: summary.id,
    name: gameName(summary.id),
    level: session ? undefined : summary.level?.(stats),
    rows,
    page: getGamePageKey(summary.id),
  };
}

export function gameNav(
  stats: PlayerStats,
  session = false,
): GameStatsPage["games"] {
  return GAME_PAGES.map((layout) => {
    const { key, id } = layout.game;
    if (layout.played)
      return { key, id, name: pageName(layout), played: layout.played(stats) };
    const summary = GAME_SUMMARIES.find((entry) => entry.id === id);
    if (!summary) throw new Error(`${key} has no player-page panel`);
    return {
      key,
      id,
      name: pageName(layout),
      played: summarize(stats, summary, session) !== undefined,
    };
  });
}

export const gamePanels = (
  stats: PlayerStats,
  session = false,
): GameSummary[] =>
  GAME_SUMMARIES.flatMap((summary) => summarize(stats, summary, session) ?? []);

export function sessionOverview({
  stats: { general, quests, challenges },
}: Player): StatSection {
  return {
    title: null,
    rows: [
      [
        {
          key: "networkLevel",
          label: "stats.levelsGained",
          value: general.networkLevel,
          color: "§b",
          leaderboard: null,
        },
        {
          key: "achievementPoints",
          label: "stats.achievementPoints",
          value: general.achievementPoints,
          color: "§6",
          leaderboard: null,
        },
        {
          key: "eventExp",
          label: "stats.event-exp",
          value: general.events[EVENT_TYPES[0].key].exp,
          color: EVENT_COLORS[EVENT_TYPES[0].period],
          leaderboard: null,
        },
      ],
      [
        {
          key: "quests",
          label: "stats.quests",
          value: quests.total,
          color: "§e",
          leaderboard: null,
        },
        {
          key: "challenges",
          label: "stats.challenges",
          value: challenges.total,
          color: "§a",
          leaderboard: null,
        },
        {
          key: "karma",
          label: "stats.karma",
          value: general.karma,
          color: "§d",
          leaderboard: null,
        },
      ],
    ],
  };
}

export function buildPlayerPage(
  player: Player,
  guild: PlayerGuild | null,
): Omit<PlayerPage, "session"> {
  const { general, quests, challenges } = player.stats;
  const { status, socials } = player;
  const lastGame = status.lastGame?.id;

  const level = general.networkLevel;
  const levelStart = getNetworkExp(Math.floor(level));
  const levelEnd = getNetworkExp(Math.floor(level) + 1);
  const current = Math.max(0, Math.round(general.networkExp - levelStart));
  const max = Math.round(levelEnd - levelStart);

  const member = guild?.members.find((m) => m.uuid === player.uuid);

  return {
    uuid: player.uuid,
    username: player.username,
    displayName: player.displayName,
    prefixName: player.prefixName,
    rank: player.rank,
    guild: guild
      ? {
          id: guild.id,
          name: guild.name,
          tag: guild.tag || undefined,
          tagFormatted: guild.tagFormatted || undefined,
        }
      : null,
    overview: {
      achievementPoints: general.achievementPoints,
      karma: general.karma,
      quests: quests.total,
      challenges: challenges.total,
      giftsSent: general.giftsSent,
      ranksGifted: general.ranksGifted,
      currentRewardStreak: general.currentRewardStreak,
      highestRewardStreak: general.highestRewardStreak,
      guildMember: member
        ? {
            questParticipation: member.questParticipation,
            daily: member.daily,
            weekly: member.weekly,
          }
        : null,
    },
    level: {
      level,
      exp: general.networkExp,
      current,
      max,
      percent: max > 0 ? Math.min(1, current / max) : 1,
      multiplier: findScore(LEVEL_MULTIPLIERS, Math.floor(level)).multiplier,
    },
    status: {
      online: status.online,
      statusHidden: status.statusHidden,
      firstLogin: status.firstLogin,
      lastLogin: status.lastLogin,
      lastLogout: status.lastLogout,
      lastGame: lastGame ? { id: lastGame, name: gameName(lastGame) } : null,
    },
    socials: {
      discord: socials.discord,
      forums: socials.forums,
      instagram: socials.instagram,
      tiktok: socials.tiktok,
      twitch: socials.twitch,
      twitter: socials.twitter,
      youtube: socials.youtube,
    },
    games: gamePanels(player.stats),
    ...freshness(player),
  };
}
