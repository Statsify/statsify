/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { BEDWARS_MODES, BedWarsModes } from "@statsify/schemas";
import {
  BaseHypixelCommand,
  BaseProfileProps,
  ProfileData,
} from "#commands/base.hypixel-command";
import {
  BedWarsChallengesProfile,
  BedWarsPracticeProfile,
  BedWarsProfile,
} from "@statsify/profiles";
import { Command } from "@statsify/discord";

@Command({ description: (t) => t("commands.bedwars") })
export class BedWarsCommand extends BaseHypixelCommand<BedWarsModes> {
  constructor() {
    super(BEDWARS_MODES);
  }

  getProfile(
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
