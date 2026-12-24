/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ActionRowBuilder,
  ApiService,
  Command,
  type CommandContext,
  type LocalizationString,
  Message,
  SelectMenuBuilder,
  SelectMenuOptionBuilder,
} from "@statsify/discord";
import { ArcadeCommand } from "./arcade/arcade.command.js";
import { ArenaBrawlCommand } from "./arenabrawl/arenabrawl.command.js";
import { BedWarsCommand } from "./bedwars/bedwars.command.js";
import { BlitzSGCommand } from "./blitzsg/blitzsg.command.js";
import { BuildBattleCommand } from "./buildbattle/buildbattle.command.js";
import { ChallengesCommand } from "./challenges/challenges.command.js";
import { Container } from "typedi";
import { CopsAndCrimsCommand } from "./copsandcrims/copsandcrims.command.js";
import { DuelsCommand } from "./duels/duels.command.js";
import { FormattedGame } from "@statsify/schemas";
import { GeneralCommand } from "./general/general.command.js";
import { MegaWallsCommand } from "./megawalls/megawalls.command.js";
import { MurderMysteryCommand } from "./murdermystery/murdermystery.command.js";
import { PaintballCommand } from "./paintball/paintball.command.js";
import { ParkourCommand } from "./parkour/parkour.command.js";
import { PitCommand } from "./pit/pit.command.js";
import { QuakeCommand } from "./quake/quake.command.js";
import { SkyWarsCommand } from "./skywars/skywars.command.js";
import { SmashHeroesCommand } from "./smashheroes/smashheroes.command.js";
import { SpeedUHCCommand } from "./speeduhc/speeduhc.command.js";
import { TNTGamesCommand } from "./tntgames/tntgames.command.js";
import { TurboKartRacersCommand } from "./turbokartracers/turbokartracers.command.js";
import { UHCCommand } from "./uhc/uhc.command.js";
import { VampireZCommand } from "./vampirez/vampirez.command.js";
import { WallsCommand } from "./walls/walls.command.js";
import { WarlordsCommand } from "./warlords/warlords.command.js";
import { WoolGamesCommand } from "./woolgames/woolgames.command.js";
import type { BaseHypixelCommand } from "#commands/base.hypixel-command";
import { type Constructor, removeFormatting } from "@statsify/util";

const MENU_TIMEOUT = 300_000;

interface Game {
  label: LocalizationString;
  emoji?: LocalizationString;
  command: Constructor<BaseHypixelCommand<any, any>>;
}

const withEmoji = (id: keyof typeof FormattedGame, command: Game["command"]): Game => ({
  label: removeFormatting(FormattedGame[id]),
  emoji: (t) => t(`emojis:games.${id}`),
  command,
});

const GAMES: Game[] = [
  withEmoji("ARCADE", ArcadeCommand),
  withEmoji("ARENA_BRAWL", ArenaBrawlCommand),
  withEmoji("BEDWARS", BedWarsCommand),
  withEmoji("BLITZSG", BlitzSGCommand),
  withEmoji("BUILD_BATTLE", BuildBattleCommand),
  { label: (t) => t("stats.challenges"), command: ChallengesCommand },
  withEmoji("COPS_AND_CRIMS", CopsAndCrimsCommand),
  withEmoji("DUELS", DuelsCommand),
  { label: removeFormatting(FormattedGame.GENERAL), command: GeneralCommand },
  withEmoji("MEGAWALLS", MegaWallsCommand),
  withEmoji("MURDER_MYSTERY", MurderMysteryCommand),
  withEmoji("PAINTBALL", PaintballCommand),
  { label: removeFormatting(FormattedGame.PARKOUR), command: ParkourCommand },
  withEmoji("PIT", PitCommand),
  withEmoji("QUAKE", QuakeCommand),
  withEmoji("SKYWARS", SkyWarsCommand),
  withEmoji("SMASH_HEROES", SmashHeroesCommand),
  withEmoji("SPEED_UHC", SpeedUHCCommand),
  withEmoji("TNT_GAMES", TNTGamesCommand),
  withEmoji("TURBO_KART_RACERS", TurboKartRacersCommand),
  withEmoji("UHC", UHCCommand),
  withEmoji("VAMPIREZ", VampireZCommand),
  withEmoji("WALLS", WallsCommand),
  withEmoji("WARLORDS", WarlordsCommand),
  withEmoji("WOOLGAMES", WoolGamesCommand),
];

@Command({
  description: "",
  slashCommand: false,
  contextMenu: (t) => t("commands.games-context-menu"),
})
export class GamesCommand {
  readonly #apiService: ApiService;

  constructor(apiService: ApiService) {
    this.#apiService = apiService;
  }

  async run(context: CommandContext) {
    const targetId = context.getInteraction().getData().target_id;
    await this.#apiService.resolveTag(targetId, "discordId", context.getUser());

    const userId = context.getInteraction().getUserId();
    const listener = context.getListener();
    const menu = new SelectMenuBuilder();

    for (const [index, { label, emoji }] of GAMES.entries()) {
      const option = new SelectMenuOptionBuilder().label(label).value(`${index}`);
      if (emoji) option.emoji(emoji);
      menu.option(option);
    }

    const timeout = setTimeout(() => {
      listener.removeHook(menu.getCustomId());
      context.getInteraction().deleteReply();
    }, MENU_TIMEOUT);

    listener.addHook(menu.getCustomId(), async (interaction) => {
      if (interaction.getUserId() !== userId) return;

      clearTimeout(timeout);
      listener.removeHook(menu.getCustomId());

      const { command } = GAMES[Number(interaction.getData().values[0])];

      try {
        const message = await Container.get(command)
          .run(context)
          .catch((error) => {
            if (error instanceof Message) return error;
            throw error;
          });

        message.components ??= [];

        await context.reply(message);
      } catch (error) {
        await context.getInteraction().deleteReply();
        throw error;
      }
    });

    return new Message({ components: [new ActionRowBuilder([menu])] });
  }
}
