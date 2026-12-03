/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { BEDWARS_MODES, BedWarsModes } from "@statsify/schemas";
import {
  BaseHypixelCommand,
  BaseProfileProps,
  ProfileData,
} from "#commands/base.hypixel-command";
import { BedWarsProfile } from "./bedwars.profile.js";
import { Command } from "@statsify/discord";
import { BedWarsChallengesProfile } from "./bedwars-challenges.profile.js";
import { BedWarsPracticeProfile } from "./bedwars-practice.profile.js";

@Command({
  description: (t) => t("commands.bedwars"),
  contextMenu: (t) => t("commands.bedwars-context-menu"),
})
export class BedWarsCommand extends BaseHypixelCommand<BedWarsModes> {
  public constructor() {
    super(BEDWARS_MODES);
  }

  public getProfile(
    base: BaseProfileProps,
    { mode }: ProfileData<BedWarsModes, never>,
  ): JSX.Element {
    if (mode.api === "challenges") {
      return <BedWarsChallengesProfile {...base} />;
    }

    if (mode.api === "practice") {
      return <BedWarsPracticeProfile {...base} mode={mode} />;
    }

    return <BedWarsProfile {...base} mode={mode} />;
  }
}
