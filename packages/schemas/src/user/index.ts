/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import { UserFooter, UserLogo } from "./footer.js";
import { UserTheme } from "./theme.js";
import { prettify } from "@statsify/util";

export const UserTier = {
  NONE: 0,
  IRON: 101,
  GOLD: 202,
  DIAMOND: 303,
  EMERALD: 404,
  NETHERITE: 505,
  STAFF: 666,
  CORE: 999,
} as const;

export type UserTier = (typeof UserTier)[keyof typeof UserTier];

const tiers = Object.entries(UserTier);

export class User {
  @Field({ mongo: { index: true, unique: true } })
  id: string;

  @Field({ mongo: { sparse: true }, store: { required: false } })
  uuid?: string;

  @Field({ store: { required: false } })
  verifiedAt?: number;

  @Field({ store: { required: false } })
  unverifiedAt?: number;

  @Field({ store: { required: false } })
  serverMember?: boolean;

  @Field({ store: { required: false } })
  serverBooster?: boolean;

  @Field({ store: { required: false } })
  patreon?: boolean;

  @Field({ type: () => Number, store: { required: false } })
  tier?: UserTier;

  @Field({ store: { required: false } })
  hasBadge?: boolean;

  @Field({ store: { required: false } })
  extrudedSkins?: boolean;

  @Field({ type: () => String, store: { required: false } })
  theme?: UserTheme;

  @Field({ store: { required: false } })
  footer?: UserFooter;

  @Field({ store: { required: false }, type: () => String })
  locale?: string | null;

  static isIron(user: User | null): boolean {
    return User.#isTier(user, UserTier.IRON);
  }

  static isGold(user: User | null): boolean {
    return User.#isTier(user, UserTier.GOLD);
  }

  static isDiamond(user: User | null): boolean {
    return User.#isTier(user, UserTier.DIAMOND);
  }

  static isEmerald(user: User | null): boolean {
    return User.#isTier(user, UserTier.EMERALD);
  }

  static isNetherite(user: User | null): boolean {
    return User.#isTier(user, UserTier.NETHERITE);
  }

  static isStaff(user: User | null): boolean {
    return User.#isTier(user, UserTier.STAFF);
  }

  static isCore(user: User | null): boolean {
    return User.#isTier(user, UserTier.CORE);
  }

  static hasExtrudedSkins(user: User | null): boolean {
    return User.#isTier(user, UserTier.GOLD) && (user?.extrudedSkins ?? false);
  }

  public static hasCustomBadge(user: User | null): boolean {
    return this.#isTier(user, UserTier.GOLD) && (user?.hasBadge ?? false);
  }

  static getLogo(user: User | null) {
    if (!user) return this.tierToLogo(UserTier.NONE);
    if (user.footer?.icon && (user.tier ?? 0) >= user.footer.icon)
      return user.footer.icon;
    if (user.tier) return this.tierToLogo(user.tier);
    return this.tierToLogo(UserTier.NONE);
  }

  static tierToLogo(tier: UserTier): UserLogo {
    switch (tier) {
      case UserTier.NONE:
        return UserLogo.DEFAULT;

      case UserTier.IRON:
        return UserLogo.IRON;

      case UserTier.GOLD:
        return UserLogo.GOLD;

      case UserTier.DIAMOND:
        return UserLogo.DIAMOND;

      case UserTier.EMERALD:
        return UserLogo.EMERALD;

      case UserTier.NETHERITE:
        return UserLogo.NETHERITE;

      case UserTier.STAFF:
        return UserLogo.AMETHYST;

      case UserTier.CORE:
        return UserLogo.RUBY;
    }
  }

  static getTierName(userOrTier: User | null | UserTier): string {
    const tier =
      typeof userOrTier === "number" ? userOrTier : userOrTier?.tier ?? UserTier.NONE;

    return prettify(tiers.find(([, value]) => value === tier)?.[0] ?? "NONE");
  }

  static #isTier(user: User | null, tier: UserTier): boolean {
    const userTier = user?.tier ?? UserTier.NONE;
    return userTier >= tier;
  }
}

export * from "./theme.js";
export * from "./footer.js";
