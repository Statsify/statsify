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
  type ApiModeFromGameModes,
  type ApiSubModeForMode,
  BEDWARS_MODES,
  BLITZSG_MODES,
  BUILD_BATTLE_MODES,
  COPS_AND_CRIMS_MODES,
  DUELS_MODES,
  GENERAL_MODES,
  type GameMode,
  type GameModeWithSubModes,
  GameModes,
  MEGAWALLS_MODES,
  MURDER_MYSTERY_MODES,
  PAINTBALL_MODES,
  PIT_MODES,
  type Player,
  QUAKE_MODES,
  SKYWARS_MODES,
  SMASH_HEROES_MODES,
  SPEED_UHC_MODES,
  type SkyWarsModes,
  type SubModeForMode,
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
  EmbedBuilder,
  type LocalizationString,
  type LocalizeFunction,
  Page,
  paginate,
  PlayerArgument,
  SubCommand,
  SubPage,
} from "@statsify/discord";
import { ArcadeProfile } from "../arcade/arcade.profile.js";
import { ArenaBrawlProfile } from "../arenabrawl/arenabrawl.profile.js";
import { BedWarsProfile, type BedWarsProfileProps } from "../bedwars/bedwars.profile.js";
import { BlitzSGProfile } from "../blitzsg/blitzsg.profile.js";
import { BuildBattleProfile } from "../buildbattle/buildbattle.profile.js";
import { CopsAndCrimsProfile } from "../copsandcrims/copsandcrims.profile.js";
import { DuelsProfile } from "../duels/duels.profile.js";
import { type GamesWithBackgrounds, mapBackground } from "#constants";
import { HistoricalGeneralProfile } from "../general/historical-general.profile.js";
import { HistoricalTimes } from "@statsify/api-client";
import { MegaWallsProfile } from "../megawalls/megawalls.profile.js";
import { MurderMysteryProfile } from "../murdermystery/murdermystery.profile.js";
import { PaintballProfile } from "../paintball/paintball.profile.js";
import { PitProfile } from "../pit/pit.profile.js";
import { QuakeProfile } from "../quake/quake.profile.js";
import { STATUS_COLORS } from "@statsify/logger";
import { SkyWarsProfile } from "../skywars/skywars.profile.js";
import { SmashHeroesProfile } from "../smashheroes/smashheroes.profile.js";
import { SpeedUHCProfile } from "../speeduhc/speeduhc.profile.js";
import { TNTGamesProfile } from "../tntgames/tntgames.profile.js";
import { TurboKartRacersProfile } from "../turbokartracers/turbokartracers.profile.js";
import { UHCProfile } from "../uhc/uhc.profile.js";
import { VampireZProfile } from "../vampirez/vampirez.profile.js";
import { WallsProfile } from "../walls/walls.profile.js";
import { WarlordsProfile } from "../warlords/warlords.profile.js";
import { WoolGamesProfile } from "../woolgames/woolgames.profile.js";
import { filterBlitzKits } from "../blitzsg/blitzsg.command.js";
import { filterMegaWallsKits } from "../megawalls/megawalls.command.js";
import { fromUnixTime } from "date-fns";
import {
  getArcadeModeDescriptions,
  getArcadeModeEmojis,
  getArcadeSubModeEmojis,
} from "../arcade/arcade.command.js";
import { getBackground, getLogo } from "@statsify/assets";
import { getDuelsModeEmojis } from "../duels/duels.command.js";
import { getTheme } from "#themes";
import { render } from "@statsify/rendering";
import type { BaseProfileProps, ModeEmoji } from "#commands/base.hypixel-command";
import type { HistoricalTimeData } from "#components";

@Command({ description: "session stats" })
export class SessionCommand {
  readonly #apiService: ApiService;

  constructor(apiService: ApiService) {
    this.#apiService = apiService;
  }

  @SubCommand({ description: (t) => t("commands.session-arcade"), args: [PlayerArgument] })
  arcade(context: CommandContext) {
    return this.run({
      context,
      modes: ARCADE_MODES,
      getProfile: (base, mode) => <ArcadeProfile {...base} mode={mode} />,
      filterModes: (_, modes) => modes.filter((mode) => mode.api !== "creeperAttack"),
      filterSubmodes: (_, mode) => {
        if (mode.api === "dropper")
          return mode.submodes.filter((submode) => submode.api !== "bestTimes");
        if (mode.api === "partyGames")
          return mode.submodes.filter((submode) => submode.api !== "roundWins");
        return mode.submodes;
      },
      getModeEmojis: getArcadeModeEmojis,
      getSubModeEmojis: getArcadeSubModeEmojis,
      getModeDescriptions: getArcadeModeDescriptions,
    });
  }

  @SubCommand({
    description: (t) => t("commands.session-arenabrawl"),
    group: "classic",
    args: [PlayerArgument],
  })
  arenabrawl(context: CommandContext) {
    return this.run({
      context,
      modes: ARENA_BRAWL_MODES,
      getProfile: (base, mode) => <ArenaBrawlProfile {...base} mode={mode} />,
    });
  }

  @SubCommand({ description: (t) => t("commands.session-bedwars"), args: [PlayerArgument] })
  bedwars(context: CommandContext) {
    return this.run({
      context,
      modes: BEDWARS_MODES,
      getProfile: (base, mode) => (
        <BedWarsProfile {...base} mode={mode as BedWarsProfileProps["mode"]} />
      ),
      filterModes: (_, modes) =>
        modes.filter((mode) => mode.api !== "challenges" && mode.api !== "practice"),
    });
  }

  @SubCommand({ description: (t) => t("commands.session-blitzsg"), args: [PlayerArgument] })
  blitzsg(context: CommandContext) {
    return this.run({
      context,
      modes: BLITZSG_MODES,
      getProfile: (base, mode) => <BlitzSGProfile {...base} mode={mode} />,
      filterModes: filterBlitzKits,
    });
  }

  @SubCommand({ description: (t) => t("commands.session-buildbattle"), args: [PlayerArgument] })
  buildbattle(context: CommandContext) {
    return this.run({
      context,
      modes: BUILD_BATTLE_MODES,
      getProfile: (base) => <BuildBattleProfile {...base} />,
    });
  }

  @SubCommand({ description: (t) => t("commands.session-copsandcrims"), args: [PlayerArgument] })
  copsandcrims(context: CommandContext) {
    return this.run({
      context,
      modes: COPS_AND_CRIMS_MODES,
      getProfile: (base, mode) => <CopsAndCrimsProfile {...base} mode={mode} />,
    });
  }

  @SubCommand({ description: (t) => t("commands.session-duels"), args: [PlayerArgument] })
  duels(context: CommandContext) {
    return this.run({
      context,
      modes: DUELS_MODES,
      getProfile: (base, mode) => <DuelsProfile {...base} mode={mode} modeIcons={undefined} />,
      filterSubmodes: (_, mode) => {
        if (mode.api === "overall")
          return mode.submodes.filter((submode) => submode.api !== "titles");
        return mode.submodes;
      },
      getModeEmojis: getDuelsModeEmojis,
    });
  }

  @SubCommand({ description: (t) => t("commands.session-general"), args: [PlayerArgument] })
  general(context: CommandContext) {
    return this.run({
      context,
      modes: GENERAL_MODES,
      getProfile: (base) => <HistoricalGeneralProfile {...base} />,
    });
  }

  @SubCommand({ description: (t) => t("commands.session-megawalls"), args: [PlayerArgument] })
  megawalls(context: CommandContext) {
    return this.run({
      context,
      modes: MEGAWALLS_MODES,
      getProfile: (base, mode) => <MegaWallsProfile {...base} mode={mode} />,
      filterModes: filterMegaWallsKits,
    });
  }

  @SubCommand({ description: (t) => t("commands.session-murdermystery"), args: [PlayerArgument] })
  murdermystery(context: CommandContext) {
    return this.run({
      context,
      modes: MURDER_MYSTERY_MODES,
      getProfile: (base, mode) => <MurderMysteryProfile {...base} mode={mode} />,
    });
  }

  @SubCommand({
    description: (t) => t("commands.session-paintball"),
    group: "classic",
    args: [PlayerArgument],
  })
  paintball(context: CommandContext) {
    return this.run({
      context,
      modes: PAINTBALL_MODES,
      getProfile: (base) => <PaintballProfile {...base} />,
    });
  }

  @SubCommand({ description: (t) => t("commands.session-pit"), args: [PlayerArgument] })
  pit(context: CommandContext) {
    return this.run({
      context,
      modes: PIT_MODES,
      getProfile: (base) => <PitProfile {...base} />,
    });
  }

  @SubCommand({
    description: (t) => t("commands.session-quake"),
    group: "classic",
    args: [PlayerArgument],
  })
  quake(context: CommandContext) {
    return this.run({
      context,
      modes: QUAKE_MODES,
      getProfile: (base, mode) => <QuakeProfile {...base} mode={mode} />,
    });
  }

  @SubCommand({ description: (t) => t("commands.session-skywars"), args: [PlayerArgument] })
  skywars(context: CommandContext) {
    return this.run({
      context,
      modes: SKYWARS_MODES,
      getProfile: (base, mode) => (
        <SkyWarsProfile
          {...base}
          mode={mode as Exclude<GameMode<SkyWarsModes>, { api: "challenges" }>}
        />
      ),
      filterModes: (_, modes) => modes.filter((mode) => mode.api !== "challenges"),
    });
  }

  @SubCommand({ description: (t) => t("commands.session-smashheroes"), args: [PlayerArgument] })
  smashheroes(context: CommandContext) {
    return this.run({
      context,
      modes: SMASH_HEROES_MODES,
      getProfile: (base, mode) => <SmashHeroesProfile {...base} mode={mode} />,
    });
  }

  @SubCommand({ description: (t) => t("commands.session-speeduhc"), args: [PlayerArgument] })
  speeduhc(context: CommandContext) {
    return this.run({
      context,
      modes: SPEED_UHC_MODES,
      getProfile: (base, mode) => <SpeedUHCProfile {...base} mode={mode} />,
    });
  }

  @SubCommand({ description: (t) => t("commands.session-tntgames"), args: [PlayerArgument] })
  tntgames(context: CommandContext) {
    return this.run({
      context,
      modes: TNT_GAMES_MODES,
      getProfile: (base, mode) => <TNTGamesProfile {...base} mode={mode} />,
    });
  }

  @SubCommand({
    description: (t) => t("commands.session-turbokartracers"),
    group: "classic",
    args: [PlayerArgument],
  })
  turbokartracers(context: CommandContext) {
    return this.run({
      context,
      modes: TURBO_KART_RACERS_MODES,
      getProfile: (base) => <TurboKartRacersProfile {...base} />,
    });
  }

  @SubCommand({ description: (t) => t("commands.session-uhc"), args: [PlayerArgument] })
  uhc(context: CommandContext) {
    return this.run({
      context,
      modes: UHC_MODES,
      getProfile: (base, mode) => <UHCProfile {...base} mode={mode} />,
    });
  }

  @SubCommand({
    description: (t) => t("commands.session-vampirez"),
    group: "classic",
    args: [PlayerArgument],
  })
  vampirez(context: CommandContext) {
    return this.run({
      context,
      modes: VAMPIREZ_MODES,
      getProfile: (base, mode) => <VampireZProfile {...base} mode={mode} />,
    });
  }

  @SubCommand({
    description: (t) => t("commands.session-walls"),
    group: "classic",
    args: [PlayerArgument],
  })
  walls(context: CommandContext) {
    return this.run({
      context,
      modes: WALLS_MODES,
      getProfile: (base) => <WallsProfile {...base} />,
    });
  }

  @SubCommand({ description: (t) => t("commands.session-warlords"), args: [PlayerArgument] })
  warlords(context: CommandContext) {
    return this.run({
      context,
      modes: WARLORDS_MODES,
      getProfile: (base, mode) => <WarlordsProfile {...base} mode={mode} />,
    });
  }

  @SubCommand({ description: (t) => t("commands.session-woolgames"), args: [PlayerArgument] })
  woolgames(context: CommandContext) {
    return this.run({
      context,
      modes: WOOLGAMES_MODES,
      getProfile: (base, mode) => <WoolGamesProfile {...base} mode={mode} />,
    });
  }

  @SubCommand({ description: (t) => t("commands.session-delete") })
  async delete(context: CommandContext) {
    const userId = context.getInteraction().getUserId();
    await this.#apiService.deletePlayerSession(userId);

    const embed = new EmbedBuilder()
      .color(STATUS_COLORS.success)
      .description((t) => t("historical.deleteSession"));

    return { embeds: [embed] };
  }

  protected async run<T extends GamesWithBackgrounds>({
    context,
    modes,
    getProfile,
    filterModes,
    filterSubmodes,
    getModeEmojis,
    getSubModeEmojis,
    getModeDescriptions,
  }: {
    context: CommandContext;
    modes: GameModes<T>;
    getProfile: (
      base: Omit<BaseProfileProps, "time"> & { time: HistoricalTimeData },
      mode: GameMode<T>
    ) => JSX.Element;
    filterModes?: (player: Player, modes: GameModeWithSubModes<T>[]) => GameModeWithSubModes<T>[];
    filterSubmodes?: (
      player: Player,
      mode: GameModeWithSubModes<T>
    ) => GameModeWithSubModes<T>["submodes"];
    getModeEmojis?(modes: GameModeWithSubModes<T>[]): ModeEmoji[];
    getSubModeEmojis?<M extends ApiModeFromGameModes<T>>(
      mode: M,
      submodes: SubModeForMode<T, M>[]
    ): ModeEmoji[];
    getModeDescriptions?(modes: GameModeWithSubModes<T>[]): LocalizationString[];
  }) {
    const user = context.getUser();

    const player = await this.#apiService.getPlayerSession(
      context.option("player"),
      user?.uuid,
      user
    );

    const [logo, skin, badge] = await Promise.all([
      getLogo(user),
      this.#apiService.getPlayerSkin(player.uuid, user),
      this.#apiService.getUserBadge(player.uuid),
    ]);

    const allModes = modes.getModes();
    const displayedModes = filterModes ? filterModes(player, allModes) : allModes;
    const modeEmojis = getModeEmojis ? getModeEmojis(displayedModes) : [];
    const modeDescriptions = getModeDescriptions ? getModeDescriptions(displayedModes) : [];

    const getContent = (t: LocalizeFunction) => {
      if (player.isNew)
        return t("historical.newSession", {
          displayName: this.#apiService.emojiDisplayName(t, player.displayName),
        });

      return Math.random() < 0.1 ? t("tips.resetSession") : undefined;
    };

    const pages: Page[] = displayedModes.map((mode, index) => {
      const pageInput = {
        label: mode.formatted,
        description: modeDescriptions[index],
        emoji: modeEmojis[index],
      };

      const submodes = filterSubmodes?.(player, mode) ?? mode.submodes;

      if (submodes.length === 0)
        return {
          ...pageInput,
          generator: async (t) => {
            const background = await getBackground(...mapBackground(modes, mode.api));

            const profile = getProfile(
              {
                player,
                skin,
                background,
                logo,
                t,
                user,
                badge,
                time: {
                  timeType: HistoricalTimes.SESSION,
                  sessionReset: player.sessionReset
                    ? fromUnixTime(player.sessionReset)
                    : new Date(),
                },
              },
              { ...mode, submode: undefined } as unknown as GameMode<T>
            );

            const canvas = render(profile, getTheme(user));
            const buffer = await canvas.toBuffer("png");

            return {
              content: getContent(t),
              files: [{ name: "session.png", data: buffer, type: "image/png" }],
              attachments: [],
            };
          },
        };

      const submodeEmojis = getSubModeEmojis ? getSubModeEmojis(mode.api, submodes) : [];

      const subPages = submodes.map(
        (submode, index): SubPage => ({
          label: submode.formatted,
          emoji: submodeEmojis[index],
          generator: async (t) => {
            const background = await getBackground(
              ...mapBackground(
                modes,
                mode.api,
                submode.api as ApiSubModeForMode<T, (typeof mode)["api"]>
              )
            );

            const profile = getProfile(
              {
                player,
                skin,
                background,
                logo,
                t,
                user,
                badge,
                time: {
                  timeType: HistoricalTimes.SESSION,
                  sessionReset: player.sessionReset
                    ? fromUnixTime(player.sessionReset)
                    : new Date(),
                },
              },
              {
                api: mode.api,
                formatted: mode.formatted,
                hypixel: mode.hypixel,
                submode,
              } as GameMode<T>
            );

            const canvas = render(profile, getTheme(user));
            const buffer = await canvas.toBuffer("png");

            return {
              content: getContent(t),
              files: [{ name: "session.png", data: buffer, type: "image/png" }],
              attachments: [],
            };
          },
        })
      );

      return { ...pageInput, subPages };
    });

    return paginate(context, pages);
  }
}
