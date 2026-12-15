/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";

export interface MayorView {
  mayor: { name: string; perks: string[] };
  minister?: { name: string; perk: string };
  // A term's year is the year after its election's.
  term: number;
}

export const toMayorView = ({ mayor }: APIData): MayorView => ({
  mayor: { name: mayor.name, perks: mayor.perks.map(({ name }: APIData) => name) },
  minister: mayor.minister && { name: mayor.minister.name, perk: mayor.minister.perk.name },
  term: mayor.election.year + 1,
});
