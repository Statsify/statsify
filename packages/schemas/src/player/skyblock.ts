/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import type { APIData } from "@statsify/util";

export class PlayerSkyBlock {
  @Field({ leaderboard: { enabled: false } })
  farming: number;

  @Field({ leaderboard: { enabled: false } })
  mining: number;

  @Field({ leaderboard: { enabled: false } })
  combat: number;

  @Field({ leaderboard: { enabled: false } })
  foraging: number;

  @Field({ leaderboard: { enabled: false } })
  fishing: number;

  @Field({ leaderboard: { enabled: false } })
  enchanting: number;

  @Field({ leaderboard: { enabled: false } })
  alchemy: number;

  @Field({ leaderboard: { enabled: false } })
  taming: number;

  @Field({ leaderboard: { enabled: false } })
  hunting: number;

  @Field({ leaderboard: { enabled: false } })
  commissions: number;

  constructor(data: APIData) {
    const achievements = data.achievements ?? {};

    this.farming = achievements.skyblock_harvester;
    this.mining = achievements.skyblock_excavator;
    this.combat = achievements.skyblock_combat;
    this.foraging = achievements.skyblock_gatherer;
    this.fishing = achievements.skyblock_angler;
    this.enchanting = achievements.skyblock_augmentation;
    this.alchemy = achievements.skyblock_concoctor;
    this.taming = achievements.skyblock_domesticator;
    this.hunting = achievements.skyblock_predator;
    this.commissions = achievements.skyblock_hard_working_miner;
  }
}
