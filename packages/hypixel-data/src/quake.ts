/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";
import type { ItemStack } from "./item-stack.ts";
import dumped from "../data/quake.json" with { type: "json" };
import { kitKey } from "./kits.ts";

// The Quake stats keys call the gun's laser its sight
const LOADOUT = [
  "case",
  "barrel",
  "trigger",
  "muzzle",
  "sight",
  "hat",
  "armor",
  "leggings",
  "boots",
] as const;

type QuakePart = (typeof LOADOUT)[number];

const PARTS = dumped as Record<QuakePart, Record<string, ItemStack>>;

// Hypixel stores the Quakezodia set as exodia
const QUAKEZODIA = { exodia: "quakezodia" };

// The laser keeps GOLD, where the muzzle's GOLD is the Golden Muzzle
const RENAMED: Partial<Record<QuakePart, Record<string, string | undefined>>> = {
  muzzle: { gold: "golden", none: "no", wood: "wooden" },
  hat: QUAKEZODIA,
  armor: QUAKEZODIA,
  leggings: QUAKEZODIA,
  boots: QUAKEZODIA,
};

const partKey = (part: QuakePart, id: string) => {
  const key = kitKey(id).replace(/(ball|hat|kit|leggings|boots)+$/, "");
  return RENAMED[part]?.[key] ?? key;
};

export function fromQuakeLoadout(quake: APIData): (ItemStack | undefined)[] {
  return LOADOUT.map((part) => {
    const id = quake?.[part];
    return id ? PARTS[part][partKey(part, id)] : undefined;
  });
}
