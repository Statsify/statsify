/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { normalizeItemText } from "#lore";
import type { APIData } from "@statsify/util";

export interface Perk {
  name: string;
  // The description keeps its § codes.
  description: string;
}

export interface MayorView {
  mayor: { name: string; perks: Perk[] };
  minister?: { name: string; perk: Perk };
  // A term's year is the year after its election's.
  term: number;
}

// Perks write stats with the private-use glyphs that lore uses.
const toPerk = ({ name, description }: Perk): Perk => ({
  name,
  description: normalizeItemText(description),
});

export const toMayorView = ({ mayor }: APIData): MayorView => ({
  mayor: { name: mayor.name, perks: mayor.perks.map(toPerk) },
  minister: mayor.minister && {
    name: mayor.minister.name,
    perk: toPerk(mayor.minister.perk),
  },
  term: mayor.election.year + 1,
});
