/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ActionRowBuilder,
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
import type { Constructor } from "@statsify/util";

const GAMES: [label: LocalizationString, command: Constructor<BaseHypixelCommand<any, any>>][] = [
  [(t) => t("games.arcade"), ArcadeCommand],
  [(t) => t("games.arenabrawl"), ArenaBrawlCommand],
  [(t) => t("games.bedwars"), BedWarsCommand],
  [(t) => t("games.blitzsg"), BlitzSGCommand],
  [(t) => t("games.buildbattle"), BuildBattleCommand],
  [(t) => t("games.challenges"), ChallengesCommand],
  [(t) => t("games.copsandcrims"), CopsAndCrimsCommand],
  [(t) => t("games.duels"), DuelsCommand],
  [(t) => t("games.general"), GeneralCommand],
  [(t) => t("games.megawalls"), MegaWallsCommand],
  [(t) => t("games.murdermystery"), MurderMysteryCommand],
  [(t) => t("games.paintball"), PaintballCommand],
  [(t) => t("games.parkour"), ParkourCommand],
  [(t) => t("games.pit"), PitCommand],
  [(t) => t("games.quake"), QuakeCommand],
  [(t) => t("games.skywars"), SkyWarsCommand],
  [(t) => t("games.smashheroes"), SmashHeroesCommand],
  [(t) => t("games.speeduhc"), SpeedUHCCommand],
  [(t) => t("games.tntgames"), TNTGamesCommand],
  [(t) => t("games.turbokartracers"), TurboKartRacersCommand],
  [(t) => t("games.uhc"), UHCCommand],
  [(t) => t("games.vampirez"), VampireZCommand],
  [(t) => t("games.walls"), WallsCommand],
  [(t) => t("games.warlords"), WarlordsCommand],
  [(t) => t("games.woolgames"), WoolGamesCommand],
];

@Command({
  description: "",
  slashCommand: false,
  contextMenu: (t) => t("commands.games-context-menu"),
})
export class GamesCommand {
  run(context: CommandContext) {
    const userId = context.getInteraction().getUserId();
    const listener = context.getListener();
    const menu = new SelectMenuBuilder();

    for (const [index, [label]] of GAMES.entries()) {
      menu.option(new SelectMenuOptionBuilder().label(label).value(`${index}`));
    }

    const timeout = setTimeout(() => {
      listener.removeHook(menu.getCustomId());
      context.reply({ components: [] });
    }, 300_000);

    listener.addHook(menu.getCustomId(), async (interaction) => {
      if (interaction.getUserId() !== userId) return;

      clearTimeout(timeout);
      listener.removeHook(menu.getCustomId());

      const [, command] = GAMES[Number(interaction.getData().values[0])];

      const message = await Container.get(command)
        .run(context)
        .catch((error) => {
          if (error instanceof Message) return error;
          throw error;
        });

      return context.reply(message);
    });

    return new Message({ components: [new ActionRowBuilder([menu])] });
  }
}
