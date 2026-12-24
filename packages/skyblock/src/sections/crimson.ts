/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type ItemTexture, KUUDRA_TIERS, type KuudraTier } from "#types";
import { KUUDRA_KEYS } from "#data";
import { add } from "@statsify/math";
import type { APIData } from "@statsify/util";

export type Faction = "mages" | "barbarians";

// In the Dojo's order.
const DOJO_TESTS = [
  "mob_kb",
  "wall_jump",
  "archer",
  "sword_swap",
  "snake",
  "lock_head",
  "fireball",
] as const;

export type DojoTest = (typeof DOJO_TESTS)[number];

const MINIBOSSES = {
  bladesoul: "bladesoul_200",
  barbarian_duke_x: "barbarian_duke_x_200",
  mage_outlaw: "mage_outlaw_200",
  ashfang: "ashfang_200",
  magma_boss: "magma_boss_500",
};

export interface CrimsonSection {
  faction?: Faction;
  reputation: Record<Faction, number>;
  kuudra: { tier: KuudraTier; completions: number; texture: ItemTexture }[];
  dojo: { test: DojoTest; points: number }[];
  dojoPoints: number;
  minibosses: { boss: string; kills: number }[];
}

export function getCrimson(member: APIData): CrimsonSection | null {
  const island = member.nether_island_player_data;

  if (!island) return null;

  const tiers = island.kuudra_completed_tiers ?? {};
  const mages = island.mages_reputation ?? 0;
  const barbarians = island.barbarians_reputation ?? 0;

  const dojo = DOJO_TESTS.map((test) => ({
    test,
    points: island.dojo?.[`dojo_points_${test}`] ?? 0,
  }));

  const dojoPoints = add(...dojo.map(({ points }) => points));

  const minibosses = Object.entries(MINIBOSSES).map(([boss, id]) => ({
    boss,
    kills: member.bestiary?.kills?.[id] ?? 0,
  }));

  // Hypixel sends the record at 0 before the member does anything on the island.
  const started =
    island.selected_faction ||
    mages !== 0 ||
    barbarians !== 0 ||
    Object.keys(tiers).length > 0 ||
    dojoPoints > 0 ||
    minibosses.some(({ kills }) => kills > 0);

  if (!started) return null;

  return {
    faction: island.selected_faction,
    reputation: { mages, barbarians },
    kuudra: KUUDRA_TIERS.map((tier) => ({
      tier,
      completions: tiers[tier] ?? 0,
      texture: { kind: "head", skin: KUUDRA_KEYS[tier] },
    })),
    dojo,
    dojoPoints,
    minibosses,
  };
}
