/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ARCADE_MODES,
  ApiModeFromGameModes,
  ArcadeModes,
  GameModeWithSubModes,
  SubModeForMode,
} from "@statsify/schemas";
import { ArcadeProfile } from "./arcade.profile.js";
import {
  BaseHypixelCommand,
  BaseProfileProps,
  ModeEmoji,
  ProfileData,
} from "#commands/base.hypixel-command";
import { Command, type LocalizationString } from "@statsify/discord";

@Command({ description: (t) => t("commands.arcade") })
export class ArcadeCommand extends BaseHypixelCommand<ArcadeModes> {
  constructor() {
    super(ARCADE_MODES);
  }

  getModeEmojis(modes: GameModeWithSubModes<ArcadeModes>[]): ModeEmoji[] {
    return getArcadeModeEmojis(modes);
  }

  getSubModeEmojis<M extends ApiModeFromGameModes<ArcadeModes>>(
    mode: M,
    submodes: SubModeForMode<ArcadeModes, M>[]
  ): ModeEmoji[] {
    return getArcadeSubModeEmojis(mode, submodes);
  }

  getModeDescriptions(modes: GameModeWithSubModes<ArcadeModes>[]): LocalizationString[] {
    return getArcadeModeDescriptions(modes);
  }

  getProfile(base: BaseProfileProps, { mode }: ProfileData<ArcadeModes>): JSX.Element {
    return <ArcadeProfile {...base} mode={mode} />;
  }
}

export function getArcadeModeEmojis(modes: GameModeWithSubModes<ArcadeModes>[]): ModeEmoji[] {
  return modes.map((mode) => (t) => t(`emojis:arcade.${mode.api}`));
}

export function getArcadeSubModeEmojis<M extends ApiModeFromGameModes<ArcadeModes>>(
  mode: M,
  submodes: SubModeForMode<ArcadeModes, M>[]
): ModeEmoji[] {
  if (mode === "zombies")
    return submodes.map((submode) => (t) => t(`emojis:zombies.${submode.api}`));

  return [];
}

const ARCADE_MODE_DESCRIPTIONS: Record<ApiModeFromGameModes<ArcadeModes>, LocalizationString> = {
  overall: (t) => t("commands.options.arcade.overall"),
  blockingDead: (t) => t("commands.options.arcade.blockingDead"),
  bountyHunters: (t) => t("commands.options.arcade.bountyHunters"),
  creeperAttack: (t) => t("commands.options.arcade.creeperAttack"),
  disasters: (t) => t("commands.options.arcade.disasters"),
  dragonWars: (t) => t("commands.options.arcade.dragonWars"),
  dropper: (t) => t("commands.options.arcade.dropper"),
  enderSpleef: (t) => t("commands.options.arcade.enderSpleef"),
  farmHunt: (t) => t("commands.options.arcade.farmHunt"),
  football: (t) => t("commands.options.arcade.football"),
  galaxyWars: (t) => t("commands.options.arcade.galaxyWars"),
  hideAndSeek: (t) => t("commands.options.arcade.hideAndSeek"),
  holeInTheWall: (t) => t("commands.options.arcade.holeInTheWall"),
  hypixelSays: (t) => t("commands.options.arcade.hypixelSays"),
  miniWalls: (t) => t("commands.options.arcade.miniWalls"),
  partyGames: (t) => t("commands.options.arcade.partyGames"),
  pixelPainters: (t) => t("commands.options.arcade.pixelPainters"),
  pixelParty: (t) => t("commands.options.arcade.pixelParty"),
  seasonal: (t) => t("commands.options.arcade.seasonal"),
  throwOut: (t) => t("commands.options.arcade.throwOut"),
  zombies: (t) => t("commands.options.arcade.zombies"),
};

export function getArcadeModeDescriptions(
  modes: GameModeWithSubModes<ArcadeModes>[]
): LocalizationString[] {
  return modes.map((mode) => ARCADE_MODE_DESCRIPTIONS[mode.api]);
}
