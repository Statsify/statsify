/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ArcadeSchema, parseArcade } from "./gamemodes/arcade/definition.ts";
import { ArenaBrawlSchema, parseArenaBrawl } from "./gamemodes/arenabrawl/definition.ts";
import { BedWarsSchema, parseBedWars } from "./gamemodes/bedwars/definition.ts";
import { BlitzSGSchema, parseBlitzSG } from "./gamemodes/blitzsg/definition.ts";
import { BuildBattleSchema, parseBuildBattle } from "./gamemodes/buildbattle/definition.ts";
import { ChallengesSchema, parseChallenges } from "./gamemodes/challenges/definition.ts";
import { CopsAndCrimsSchema, parseCopsAndCrims } from "./gamemodes/copsandcrims/definition.ts";
import { DuelsSchema, parseDuels } from "./gamemodes/duels/definition.ts";
import { GeneralSchema, parseGeneral } from "./gamemodes/general/definition.ts";
import { MegaWallsSchema, parseMegaWalls } from "./gamemodes/megawalls/definition.ts";
import { MurderMysterySchema, parseMurderMystery } from "./gamemodes/murdermystery/definition.ts";
import { PaintballSchema, parsePaintball } from "./gamemodes/paintball/definition.ts";
import { ParkourSchema, parseParkour } from "./gamemodes/parkour/definition.ts";
import { PitSchema, parsePit } from "./gamemodes/pit/definition.ts";
import { QuakeSchema, parseQuake } from "./gamemodes/quake/definition.ts";
import { QuestsSchema, parseQuests } from "./gamemodes/quests/definition.ts";
import { SkyWarsSchema, parseSkyWars } from "./gamemodes/skywars/definition.ts";
import { SmashHeroesSchema, parseSmashHeroes } from "./gamemodes/smashheroes/definition.ts";
import { SpeedUHCSchema, parseSpeedUHC } from "./gamemodes/speeduhc/definition.ts";
import { TNTGamesSchema, parseTNTGames } from "./gamemodes/tntgames/definition.ts";
import {
  TurboKartRacersSchema,
  parseTurboKartRacers,
} from "./gamemodes/turbokartracers/definition.ts";
import { UHCSchema, parseUHC } from "./gamemodes/uhc/definition.ts";
import { VampireZSchema, parseVampireZ } from "./gamemodes/vampirez/definition.ts";
import { WallsSchema, parseWalls } from "./gamemodes/walls/definition.ts";
import { WarlordsSchema, parseWarlords } from "./gamemodes/warlords/definition.ts";
import { WoolGamesSchema, parseWoolGames } from "./gamemodes/woolgames/definition.ts";
import type { APIData } from "@statsify/util";
import { s } from "#definition/s";

export const PlayerStatsSchema = s
  .object({
    arcade: ArcadeSchema,
    arenabrawl: ArenaBrawlSchema,
    bedwars: BedWarsSchema,
    blitzsg: BlitzSGSchema,
    buildbattle: BuildBattleSchema,
    challenges: ChallengesSchema,
    copsandcrims: CopsAndCrimsSchema,
    duels: DuelsSchema,
    general: GeneralSchema,
    megawalls: MegaWallsSchema,
    murdermystery: MurderMysterySchema,
    paintball: PaintballSchema,
    parkour: ParkourSchema,
    pit: PitSchema,
    quake: QuakeSchema,
    quests: QuestsSchema,
    skywars: SkyWarsSchema,
    smashheroes: SmashHeroesSchema,
    speeduhc: SpeedUHCSchema,
    tntgames: TNTGamesSchema,
    turbokartracers: TurboKartRacersSchema,
    uhc: UHCSchema,
    vampirez: VampireZSchema,
    walls: WallsSchema,
    warlords: WarlordsSchema,
    woolgames: WoolGamesSchema,
  })
  .leaderboard({ fieldName: "" });

export type PlayerStats = s.infer<typeof PlayerStatsSchema>;

export function parsePlayerStats(data: APIData = {}): s.input<typeof PlayerStatsSchema> {
  const achievements = data.achievements ?? {};
  const stats = data.stats ?? {};
  const legacy = stats.Legacy ?? {};

  return {
    arcade: parseArcade(stats.Arcade, achievements),
    arenabrawl: parseArenaBrawl(stats.Arena, legacy),
    bedwars: parseBedWars(stats.Bedwars),
    blitzsg: parseBlitzSG(stats.HungerGames),
    buildbattle: parseBuildBattle(stats.BuildBattle, achievements),
    challenges: parseChallenges(data.challenges?.all_time, achievements),
    copsandcrims: parseCopsAndCrims(stats.MCGO),
    duels: parseDuels(stats.Duels),
    general: parseGeneral(data, legacy),
    megawalls: parseMegaWalls(stats.Walls3),
    murdermystery: parseMurderMystery(stats.MurderMystery, achievements),
    paintball: parsePaintball(stats.Paintball, legacy),
    parkour: parseParkour(data.parkourCompletions),
    pit: parsePit(stats.Pit?.profile, stats.Pit?.pit_stats_ptl),
    quake: parseQuake(stats.Quake, achievements, legacy),
    quests: parseQuests(data.quests),
    skywars: parseSkyWars(stats.SkyWars, achievements),
    smashheroes: parseSmashHeroes(stats.SuperSmash),
    speeduhc: parseSpeedUHC(stats.SpeedUHC),
    tntgames: parseTNTGames(stats.TNTGames, achievements),
    turbokartracers: parseTurboKartRacers(stats.GingerBread, legacy),
    uhc: parseUHC(stats.UHC),
    vampirez: parseVampireZ(stats.VampireZ, legacy),
    walls: parseWalls(stats.Walls, legacy),
    warlords: parseWarlords(stats.Battleground),
    woolgames: parseWoolGames(stats.WoolGames, achievements),
  };
}
