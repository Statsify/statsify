/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";

interface Perk {
  name: string;
}

export interface MayorView {
  mayor: { name: string; perks: Perk[] };
  minister?: { name: string; perk: Perk };
  // A term's year is the year after its election's.
  term: number;
}

const toPerk = ({ name }: Perk): Perk => ({ name });

export const toMayorView = ({ mayor }: APIData): MayorView => ({
  mayor: { name: mayor.name, perks: mayor.perks.map(toPerk) },
  minister: mayor.minister && {
    name: mayor.minister.name,
    perk: toPerk(mayor.minister.perk),
  },
  term: mayor.election.year + 1,
});
