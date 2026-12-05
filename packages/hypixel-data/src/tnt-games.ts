/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";
import { ARMOR, inRange } from "./kits.js";
import type { ItemStack } from "./item-stack.js";
import dumped from "../data/tnt-games.json" with { type: "json" };

export interface TntGamesMode {
  name: string;
  tokens: Record<string, ItemStack>;
  default: Record<string, string>;
}

// Built by scripts/import-dump.ts from the game's layout editors
const MODES = dumped as Record<string, TntGamesMode>;

export const TNT_GAMES_LAYOUTS = Object.entries(MODES).map(([key, { name }]) => ({ key, name }));

export function fromTntGamesLayout(
  stored: APIData | null | undefined,
  key: string
): (ItemStack | undefined)[] {
  const mode = MODES[key];
  if (!mode) throw new Error(`No TNT Games layout ${key}`);

  // No armor, so the slots end where it would start
  const slots: (ItemStack | undefined)[] = Array.from({ length: ARMOR.boots });

  for (const [slot, token] of Object.entries(stored ?? mode.default)) {
    if (!inRange(Number(slot), slots.length)) continue;

    const item = mode.tokens[token];
    if (!item) throw new Error(`No TNT Games ${key} item ${token}`);
    slots[Number(slot)] = item;
  }

  return slots;
}
