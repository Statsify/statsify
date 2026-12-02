/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  BaseHypixelCommand,
  BaseProfileProps,
  ProfileData,
} from "#commands/base.hypixel-command";
import { Command } from "@statsify/discord";
import { SKYWARS_MODES, SkyWarsModes } from "@statsify/schemas";
import { SkyWarsChallengesProfile } from "./skywars-challenges.profile.js";
import { SkyWarsProfile } from "./skywars.profile.js";

@Command({ description: (t) => t("commands.skywars") })
export class SkyWarsCommand extends BaseHypixelCommand<SkyWarsModes> {
  public constructor() {
    super(SKYWARS_MODES);
  }

  public override getProfile(
    base: BaseProfileProps,
    { mode }: ProfileData<SkyWarsModes, never>
  ): JSX.Element {
    if (mode.api === "challenges") {
      return <SkyWarsChallengesProfile {...base} />;
    }

    return <SkyWarsProfile {...base} mode={mode} />;
  }
}
