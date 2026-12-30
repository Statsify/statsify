/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Service } from "typedi";
import { UserService } from "./user.service.js";
import { UserTier } from "@statsify/schemas";

// Highest tier first, so findTier and findRoleTier pick the highest one a member has
export const PREMIUM_TIERS = [
  UserTier.NETHERITE,
  UserTier.EMERALD,
  UserTier.DIAMOND,
  UserTier.GOLD,
  UserTier.IRON,
] as const;

export type PremiumTier = (typeof PREMIUM_TIERS)[number];

@Service()
export class PremiumService {
  readonly tiers: Record<PremiumTier, Set<string>> = {
    [UserTier.IRON]: new Set(),
    [UserTier.GOLD]: new Set(),
    [UserTier.DIAMOND]: new Set(),
    [UserTier.EMERALD]: new Set(),
    [UserTier.NETHERITE]: new Set(),
  };

  readonly serverBoosters = new Set<string>();
  readonly patreons = new Set<string>();

  #load?: Promise<void>;

  readonly #userService: UserService;

  constructor(userService: UserService) {
    this.#userService = userService;
  }

  load() {
    this.#load ??= this.#loadPremium().catch((error) => {
      this.#load = undefined;
      throw error;
    });

    return this.#load;
  }

  async forget(memberId: string) {
    await this.#load?.catch(() => null);

    for (const tier of PREMIUM_TIERS) this.tiers[tier].delete(memberId);
    this.patreons.delete(memberId);
    this.serverBoosters.delete(memberId);
  }

  async revertOnFailure(memberId: string, update: () => Promise<void>) {
    const tier = this.findTier(memberId);
    const isPatreon = this.patreons.has(memberId);
    const isServerBooster = this.serverBoosters.has(memberId);

    try {
      await update();
    } catch (error) {
      await this.forget(memberId);

      if (tier) this.setTier(memberId, tier);
      if (isPatreon) this.patreons.add(memberId);
      if (isServerBooster) this.serverBoosters.add(memberId);

      throw error;
    }
  }

  findTier(memberId: string) {
    return PREMIUM_TIERS.find((tier) => this.tiers[tier].has(memberId));
  }

  setTier(memberId: string, tier: PremiumTier) {
    for (const premiumTier of PREMIUM_TIERS) this.tiers[premiumTier].delete(memberId);
    this.tiers[tier].add(memberId);
  }

  async #loadPremium() {
    const users = await this.#userService.findAllPremium();

    for (const user of users) {
      if (user.tier in this.tiers) this.tiers[user.tier as PremiumTier].add(user.id);
      if (user.patreon) this.patreons.add(user.id);
      if (user.serverBooster) this.serverBoosters.add(user.id);
    }
  }
}
