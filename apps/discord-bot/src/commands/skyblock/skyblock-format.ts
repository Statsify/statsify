/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { formatTime } from "@statsify/util";
import type { LocalizeFunction } from "@statsify/discord";
import type { JacobBracket, Rarity } from "@statsify/skyblock";

export const RARITY_COLORS: Record<Rarity, string> = {
  COMMON: "§f",
  UNCOMMON: "§a",
  RARE: "§9",
  EPIC: "§5",
  LEGENDARY: "§6",
  MYTHIC: "§d",
  DIVINE: "§b",
  SPECIAL: "§c",
  VERY_SPECIAL: "§c",
  ULTIMATE: "§4",
  ADMIN: "§4",
};

export const MEDAL_COLORS: Record<JacobBracket, string> = {
  bronze: "§c",
  silver: "§f",
  gold: "§6",
  platinum: "§3",
  diamond: "§b",
};

export const formatPriceAge = (t: LocalizeFunction, asOf: number) =>
  t("skyblock.pricesAsOf", {
    time: formatTime(Date.now() - asOf, { entries: 1 }),
  });

export const formatProgress = (t: LocalizeFunction, value: number, max: number) =>
  `${value >= max ? "§6" : "§e"}${t(value)}§7/${t(max)}`;

export const formatFraction = (t: LocalizeFunction, value: number, max: number, color: string) =>
  `${t(value)}§7/${color}${t(max)}`;
