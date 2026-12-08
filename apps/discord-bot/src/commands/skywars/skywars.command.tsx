/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { BaseHypixelCommand, BaseProfileProps, ProfileData } from "#commands/base.hypixel-command";
import { Command } from "@statsify/discord";
import {
  ApiModeFromGameModes,
  Player,
  SKYWARS_MODES,
  SkyWarsMode,
  SkyWarsModes,
} from "@statsify/schemas";
import { SkyWarsChallengesProfile } from "./skywars-challenges.profile.js";
import { skyWarsKitArmor } from "@statsify/hypixel-data";
import { SkyWarsProfile } from "./skywars.profile.js";

@Command({ description: (t) => t("commands.skywars") })
export class SkyWarsCommand extends BaseHypixelCommand<SkyWarsModes> {
  constructor() {
    super(SKYWARS_MODES);
  }

  getArmor(player: Player, api: ApiModeFromGameModes<SkyWarsModes>) {
    if (api === "challenges") return;

    const { kitId, kitMenu }: SkyWarsMode = player.stats.skywars[api];
    return kitId ? skyWarsKitArmor(kitId, kitMenu) : undefined;
  }

  getProfile(base: BaseProfileProps, { mode }: ProfileData<SkyWarsModes, never>): JSX.Element {
    if (mode.api === "challenges") {
      return <SkyWarsChallengesProfile {...base} />;
    }

    return <SkyWarsProfile {...base} mode={mode} />;
  }
}
