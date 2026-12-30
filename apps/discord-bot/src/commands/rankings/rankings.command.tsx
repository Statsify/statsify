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
  FormattedGame,
  GENERAL_MODES,
  GameModes,
  MEGAWALLS_MODES,
  MURDER_MYSTERY_MODES,
  PAINTBALL_MODES,
  PARKOUR_MODES,
  PIT_MODES,
  Player,
  PlayerStats,
  QUAKE_MODES,
  QUEST_MODES,
  SKYWARS_MODES,
  SMASH_HEROES_MODES,
  SPEED_UHC_MODES,
  TNT_GAMES_MODES,
  TURBO_KART_RACERS_MODES,
  UHC_MODES,
  UserTier,
  VAMPIREZ_MODES,
  WALLS_MODES,
  WARLORDS_MODES,
  WOOLGAMES_MODES,
  getLeaderboardFields,
} from "@statsify/schemas";
import {
  ApiService,
  ButtonBuilder,
  Command,
  CommandContext,
  ErrorMessage,
  scrollingPagination,
  PlayerArgument,
  SubCommand,
  type SubCommandOptions,
} from "@statsify/discord";
import { ButtonStyle } from "discord-api-types/v10";
import { type GamesWithBackgrounds, mapBackground } from "#constants";
import { RankingsProfile } from "./rankings.profile.js";
import { arrayGroup } from "@statsify/util";
import { formatProfileName } from "@statsify/skyblock";
import { games } from "./games.js";
import { getBackground, getLogo } from "@statsify/assets";
import { getSkyBlockBackground } from "../skyblock/cards.js";
import { getTheme } from "#themes";
import { render } from "@statsify/rendering";
import type { Image } from "skia-canvas";
import type { PostLeaderboardRankingsResponse } from "@statsify/api-client";

const fields = getLeaderboardFields(Player).map(([key]) => key);

const options: Partial<SubCommandOptions> = {
  args: [PlayerArgument],
  tier: UserTier.IRON,
  preview: "rankings.png",
};

interface RankingsPages {
  player: Player;
  rankings: PostLeaderboardRankingsResponse[];
  loadBackground: () => Promise<Image>;
  game?: string;
}

@Command({
  description: (t) => t("commands.rankings"),
  tier: UserTier.IRON,
  preview: "rankings.png",
})
export class RankingsCommand {
  readonly #apiService: ApiService;

  constructor(apiService: ApiService) {
    this.#apiService = apiService;
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-all"),
  })
  all(context: CommandContext) {
    return this.#run(context, "all", GENERAL_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-arcade"),
  })
  arcade(context: CommandContext) {
    return this.#run(context, "arcade", ARCADE_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-arenabrawl"),
    group: "classic",
  })
  arenabrawl(context: CommandContext) {
    return this.#run(context, "arenabrawl", ARENA_BRAWL_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-bedwars"),
  })
  bedwars(context: CommandContext) {
    return this.#run(context, "bedwars", BEDWARS_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-blitzsg"),
  })
  blitzsg(context: CommandContext) {
    return this.#run(context, "blitzsg", BLITZSG_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-buildbattle"),
  })
  buildbattle(context: CommandContext) {
    return this.#run(context, "buildbattle", BUILD_BATTLE_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-challenges"),
  })
  challenges(context: CommandContext) {
    return this.#run(context, "challenges", CHALLENGE_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-copsandcrims"),
  })
  copsandcrims(context: CommandContext) {
    return this.#run(context, "copsandcrims", COPS_AND_CRIMS_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-duels"),
  })
  duels(context: CommandContext) {
    return this.#run(context, "duels", DUELS_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-general"),
  })
  general(context: CommandContext) {
    return this.#run(context, "general", GENERAL_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-megawalls"),
  })
  megawalls(context: CommandContext) {
    return this.#run(context, "megawalls", MEGAWALLS_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-murdermystery"),
  })
  murdermystery(context: CommandContext) {
    return this.#run(context, "murdermystery", MURDER_MYSTERY_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-paintball"),
    group: "classic",
  })
  paintball(context: CommandContext) {
    return this.#run(context, "paintball", PAINTBALL_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-parkour"),
  })
  parkour(context: CommandContext) {
    return this.#run(context, "parkour", PARKOUR_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-pit"),
  })
  pit(context: CommandContext) {
    return this.#run(context, "pit", PIT_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-quake"),
    group: "classic",
  })
  quake(context: CommandContext) {
    return this.#run(context, "quake", QUAKE_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-quests"),
  })
  quests(context: CommandContext) {
    return this.#run(context, "quests", QUEST_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-skyblock"),
  })
  async skyblock(context: CommandContext) {
    const player = await this.#apiService.getPlayer(context.option("player"), context.getUser());
    const { profiles, rankings } = await this.#apiService.getSkyBlockRankings(player.uuid);

    const profileNames = new Map(
      profiles.map((profile) => [profile.profileId, formatProfileName(profile)])
    );

    return this.#paginate(context, {
      player,
      rankings: rankings.map((ranking) => ({
        ...ranking,
        name: `${ranking.name} §7(${profileNames.get(ranking.profileId)}§7)`,
      })),
      loadBackground: getSkyBlockBackground,
      game: FormattedGame.SKYBLOCK,
    });
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-skywars"),
  })
  skywars(context: CommandContext) {
    return this.#run(context, "skywars", SKYWARS_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-smashheroes"),
  })
  smashheroes(context: CommandContext) {
    return this.#run(context, "smashheroes", SMASH_HEROES_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-speeduhc"),
  })
  speeduhc(context: CommandContext) {
    return this.#run(context, "speeduhc", SPEED_UHC_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-tntgames"),
  })
  tntgames(context: CommandContext) {
    return this.#run(context, "tntgames", TNT_GAMES_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-turbokartracers"),
    group: "classic",
  })
  turbokartracers(context: CommandContext) {
    return this.#run(context, "turbokartracers", TURBO_KART_RACERS_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-uhc"),
  })
  uhc(context: CommandContext) {
    return this.#run(context, "uhc", UHC_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-vampirez"),
    group: "classic",
  })
  vampirez(context: CommandContext) {
    return this.#run(context, "vampirez", VAMPIREZ_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-walls"),
    group: "classic",
  })
  walls(context: CommandContext) {
    return this.#run(context, "walls", WALLS_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-warlords"),
  })
  warlords(context: CommandContext) {
    return this.#run(context, "warlords", WARLORDS_MODES);
  }

  @SubCommand({
    ...options,
    description: (t) => t("commands.rankings-woolgames"),
  })
  woolgames(context: CommandContext) {
    return this.#run(context, "woolgames", WOOLGAMES_MODES);
  }

  async #run<T extends GamesWithBackgrounds>(
    context: CommandContext,
    game: keyof PlayerStats | "all",
    modes: GameModes<T>
  ) {
    const player = await this.#apiService.getPlayer(context.option("player"), context.getUser());

    const isGameNotAll = game !== "all";

    const filteredFields = isGameNotAll
      ? fields.filter((f) => f.startsWith(`stats.${game}`))
      : fields;

    const rankings = await this.#apiService.getPlayerRankings(filteredFields, player.uuid);

    return this.#paginate(context, {
      player,
      rankings,
      loadBackground: () => getBackground(...mapBackground(modes, modes.getApiModes()[0])),
      game: isGameNotAll ? games.find((g) => g.key === game)?.formatted : undefined,
    });
  }

  async #paginate(
    context: CommandContext,
    { player, rankings, loadBackground, game }: RankingsPages
  ) {
    const user = context.getUser();
    const t = context.t();

    if (rankings.length === 0)
      throw new ErrorMessage(
        (t) => t("errors.noRankings.title"),
        (t) =>
          t("errors.noRankings.description", {
            displayName: this.#apiService.emojiDisplayName(t, player.displayName),
          })
      );

    const [skin, badge, logo, background] = await Promise.all([
      this.#apiService.getPlayerSkin(player.uuid, user),
      this.#apiService.getUserBadge(player.uuid),
      getLogo(user),
      loadBackground(),
    ]);

    const groups = arrayGroup(
      rankings.sort((a, b) => a.rank - b.rank),
      10
    );

    return scrollingPagination(
      context,
      groups.map(
        (group) => () =>
          render(
            <RankingsProfile
              background={background}
              data={group}
              logo={logo}
              badge={badge}
              player={player}
              skin={skin}
              t={t}
              user={user}
              game={game}
            />,
            getTheme(user)
          )
      ),
      new ButtonBuilder().emoji(t("emojis:up")).style(ButtonStyle.Success),
      new ButtonBuilder().emoji(t("emojis:down")).style(ButtonStyle.Danger),
      true
    );
  }
}
