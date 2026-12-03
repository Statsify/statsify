/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ARCADE_MODES,
  ARENA_BRAWL_MODES,
  BEDWARS_MODES,
  BLITZSG_MODES,
  BUILD_BATTLE_MODES,
  CHALLENGE_MODES,
  COPS_AND_CRIMS_MODES,
  DUELS_MODES,
  GENERAL_MODES,
  GameModes,
  MEGAWALLS_MODES,
  MURDER_MYSTERY_MODES,
  PAINTBALL_MODES,
  PARKOUR_MODES,
  PIT_MODES,
  PlayerStats,
  QUAKE_MODES,
  QUEST_MODES,
  SKYWARS_MODES,
  SMASH_HEROES_MODES,
  SPEED_UHC_MODES,
  TNT_GAMES_MODES,
  TURBO_KART_RACERS_MODES,
  UHC_MODES,
  VAMPIREZ_MODES,
  WALLS_MODES,
  WARLORDS_MODES,
  WOOLGAMES_MODES,
} from "@statsify/schemas";
import {
  ApiService,
  Command,
  CommandContext,
  SubCommand,
} from "@statsify/discord";
import { BaseLeaderboardCommand } from "./base.leaderboard-command.js";
import { Container } from "typedi";
import { GamesWithBackgrounds, mapBackground } from "#constants";
import { GuildLeaderboardArgument } from "./guild-leaderboard.argument.js";
import { GuildLeaderboardSubCommand } from "./guild-leaderboard.subcommand.js";
import {
  PlayerLeaderboardArgument,
} from "./player-leaderboard.argument.js";
import { SkyBlockLeaderboardArgument } from "./skyblock-leaderboard.argument.js";
import { SkyBlockLeaderboardSubCommand } from "./skyblock-leaderboard.subcommand.js";
import { getBackground } from "@statsify/assets";

@Command({
  name: "leaderboard",
  description: (t) => t("commands.player-leaderboard"),
})
export class PlayerLeaderboardCommand extends BaseLeaderboardCommand {
  readonly #apiService: ApiService;

  constructor(apiService: ApiService) {
    super();
    this.#apiService = apiService;
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-arcade"),
    args: [new PlayerLeaderboardArgument("arcade")],
  })
  arcade(context: CommandContext) {
    return this.#run(context, "arcade", ARCADE_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-arenabrawl"),
    args: [new PlayerLeaderboardArgument("arenabrawl")],
    group: "classic",
  })
  arenabrawl(context: CommandContext) {
    return this.#run(context, "arenabrawl", ARENA_BRAWL_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-bedwars"),
    args: [new PlayerLeaderboardArgument("bedwars")],
  })
  bedwars(context: CommandContext) {
    return this.#run(context, "bedwars", BEDWARS_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-blitzsg"),
    args: [new PlayerLeaderboardArgument("blitzsg")],
  })
  blitzsg(context: CommandContext) {
    return this.#run(context, "blitzsg", BLITZSG_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-buildbattle"),
    args: [new PlayerLeaderboardArgument("buildbattle")],
  })
  buildbattle(context: CommandContext) {
    return this.#run(context, "buildbattle", BUILD_BATTLE_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-challenges"),
    args: [new PlayerLeaderboardArgument("challenges")],
  })
  challenges(context: CommandContext) {
    return this.#run(context, "challenges", CHALLENGE_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-copsandcrims"),
    args: [new PlayerLeaderboardArgument("copsandcrims")],
  })
  copsandcrims(context: CommandContext) {
    return this.#run(context, "copsandcrims", COPS_AND_CRIMS_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-duels"),
    args: [new PlayerLeaderboardArgument("duels")],
  })
  duels(context: CommandContext) {
    return this.#run(context, "duels", DUELS_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-general"),
    args: [new PlayerLeaderboardArgument("general")],
  })
  general(context: CommandContext) {
    return this.#run(context, "general", GENERAL_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-megawalls"),
    args: [new PlayerLeaderboardArgument("megawalls")],
  })
  megawalls(context: CommandContext) {
    return this.#run(context, "megawalls", MEGAWALLS_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-murdermystery"),
    args: [new PlayerLeaderboardArgument("murdermystery")],
  })
  murdermystery(context: CommandContext) {
    return this.#run(context, "murdermystery", MURDER_MYSTERY_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-paintball"),
    args: [new PlayerLeaderboardArgument("paintball")],
    group: "classic",
  })
  paintball(context: CommandContext) {
    return this.#run(context, "paintball", PAINTBALL_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-parkour"),
    args: [new PlayerLeaderboardArgument("parkour")],
  })
  parkour(context: CommandContext) {
    return this.#run(context, "parkour", PARKOUR_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-pit"),
    args: [new PlayerLeaderboardArgument("pit")],
  })
  pit(context: CommandContext) {
    return this.#run(context, "pit", PIT_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-quake"),
    args: [new PlayerLeaderboardArgument("quake")],
    group: "classic",
  })
  quake(context: CommandContext) {
    return this.#run(context, "quake", QUAKE_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-quests"),
    args: [new PlayerLeaderboardArgument("quests")],
  })
  quests(context: CommandContext) {
    return this.#run(context, "quests", QUEST_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-skywars"),
    args: [new PlayerLeaderboardArgument("skywars")],
  })
  skywars(context: CommandContext) {
    return this.#run(context, "skywars", SKYWARS_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-smashheroes"),
    args: [new PlayerLeaderboardArgument("smashheroes")],
  })
  smashheroes(context: CommandContext) {
    return this.#run(context, "smashheroes", SMASH_HEROES_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-speeduhc"),
    args: [new PlayerLeaderboardArgument("speeduhc")],
  })
  speeduhc(context: CommandContext) {
    return this.#run(context, "speeduhc", SPEED_UHC_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-tntgames"),
    args: [new PlayerLeaderboardArgument("tntgames")],
  })
  tntgames(context: CommandContext) {
    return this.#run(context, "tntgames", TNT_GAMES_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-turbokartracers"),
    args: [new PlayerLeaderboardArgument("turbokartracers")],
    group: "classic",
  })
  turbokartracers(context: CommandContext) {
    return this.#run(context, "turbokartracers", TURBO_KART_RACERS_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-uhc"),
    args: [new PlayerLeaderboardArgument("uhc")],
  })
  uhc(context: CommandContext) {
    return this.#run(context, "uhc", UHC_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-vampirez"),
    args: [new PlayerLeaderboardArgument("vampirez")],
    group: "classic",
  })
  vampirez(context: CommandContext) {
    return this.#run(context, "vampirez", VAMPIREZ_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-walls"),
    args: [new PlayerLeaderboardArgument("walls")],
    group: "classic",
  })
  walls(context: CommandContext) {
    return this.#run(context, "walls", WALLS_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-warlords"),
    args: [new PlayerLeaderboardArgument("warlords")],
  })
  warlords(context: CommandContext) {
    return this.#run(context, "warlords", WARLORDS_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.leaderboard-woolgames"),
    args: [new PlayerLeaderboardArgument("woolgames")],
  })
  woolgames(context: CommandContext) {
    return this.#run(context, "woolgames", WOOLGAMES_MODES);
  }

  @SubCommand({
    description: (t) => t("commands.guild-leaderboard"),
    args: [GuildLeaderboardArgument],
  })
  async guild(context: CommandContext) {
    return Container.get(GuildLeaderboardSubCommand).leaderboard(context);
  }

  @SubCommand({
    description: (t) => t("commands.skyblock-leaderboard"),
    args: [SkyBlockLeaderboardArgument],
  })
  public async skyblock(context: CommandContext) {
    return Container.get(SkyBlockLeaderboardSubCommand).leaderboard(context);
  }

  async #run<T extends GamesWithBackgrounds>(
    context: CommandContext,
    prefix: keyof PlayerStats,
    modes: GameModes<T>
  ) {
    const leaderboard = context.option<string>("leaderboard");

    const field = `stats.${prefix}.${leaderboard.replaceAll(" ", ".")}`;

    const background = await getBackground(
      ...mapBackground(modes, modes.getApiModes()[0])
    );

    const getLeaderboard = this.#apiService.getPlayerLeaderboard.bind(this.#apiService);

    return this.createLeaderboard({
      context,
      background,
      field,
      getLeaderboard,
      type: "player",
      getLeaderboardDataIcon: (id) => this.#apiService.getPlayerHead(id, 24),
    });
  }
}
