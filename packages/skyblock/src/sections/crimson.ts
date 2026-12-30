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

// Each rank's least reputation, from the wiki's Factions page.
const REPUTATION_RANKS = [
  ["hero", 12_000],
  ["honored", 7000],
  ["trusted", 3000],
  ["friendly", 1000],
  ["neutral", 0],
] as const;

export type ReputationRank = (typeof REPUTATION_RANKS)[number][0];

const DOJO_GRADES = [
  ["S", 1000],
  ["A", 800],
  ["B", 600],
  ["C", 400],
  ["D", 200],
  ["F", 0],
] as const;

export type DojoGrade = (typeof DOJO_GRADES)[number][0];

// Each belt's least total of the tests' points, from the wiki's Dojo page.
const DOJO_BELTS = [
  ["black", 7000],
  ["brown", 6000],
  ["blue", 4000],
  ["green", 2000],
  ["yellow", 1000],
  ["white", 0],
] as const;

export type DojoBelt = (typeof DOJO_BELTS)[number][0];

const getReputationRank = (reputation: number) =>
  REPUTATION_RANKS.find(([, lowest]) => reputation >= lowest)?.[0] ?? "neutral";

const getDojoGrade = (points: number) => DOJO_GRADES.find(([, lowest]) => points >= lowest)![0];

const MINIBOSSES = [
  { boss: "bladesoul", killId: "bladesoul_200" },
  { boss: "barbarian_duke_x", killId: "barbarian_duke_x_200" },
  { boss: "mage_outlaw", killId: "mage_outlaw_200" },
  { boss: "ashfang", killId: "ashfang_200" },
  { boss: "magma_boss", killId: "magma_boss_500" },
];

export interface CrimsonSection {
  faction?: Faction;
  reputation: Record<Faction, number>;
  reputationRanks: Record<Faction, ReputationRank>;
  kuudra: { tier: KuudraTier; completions: number; highestWave?: number; texture: ItemTexture }[];
  dojo: DojoTestResult[];
  dojoPoints: number;
  dojoBelt: DojoBelt;
  minibosses: { boss: string; kills: number }[];
}

interface DojoTestResult {
  test: DojoTest;
  points: number;
  grade?: DojoGrade;
  time?: number;
}

export function getCrimson(member: APIData): CrimsonSection | null {
  const island = member.nether_island_player_data;

  if (!island) return null;

  const tiers = island.kuudra_completed_tiers ?? {};
  const mages = island.mages_reputation ?? 0;
  const barbarians = island.barbarians_reputation ?? 0;

  const dojo = DOJO_TESTS.map((test) => {
    const points = island.dojo?.[`dojo_points_${test}`];
    return {
      test,
      points: points ?? 0,
      grade: points === undefined ? undefined : getDojoGrade(points),
      time: island.dojo?.[`dojo_time_${test}`],
    };
  });

  const dojoPoints = add(...dojo.map(({ points }) => points));

  const minibosses = MINIBOSSES.map(({ boss, killId }) => ({
    boss,
    kills: member.bestiary?.kills?.[killId] ?? 0,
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
    reputationRanks: {
      mages: getReputationRank(mages),
      barbarians: getReputationRank(barbarians),
    },
    kuudra: KUUDRA_TIERS.map((tier) => ({
      tier,
      completions: tiers[tier] ?? 0,
      highestWave: tiers[`highest_wave_${tier}`],
      texture: { kind: "head", skin: KUUDRA_KEYS[tier] },
    })),
    dojo,
    dojoPoints,
    dojoBelt: DOJO_BELTS.find(([, lowest]) => dojoPoints >= lowest)![0],
    minibosses,
  };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getReputationRank", () => {
    it("should start each rank at its least reputation", () => {
      expect(getReputationRank(-500)).toBe("neutral");
      expect(getReputationRank(0)).toBe("neutral");
      expect(getReputationRank(999)).toBe("neutral");
      expect(getReputationRank(1000)).toBe("friendly");
      expect(getReputationRank(12_000)).toBe("hero");
      expect(getReputationRank(50_000)).toBe("hero");
    });
  });

  suite("getDojoGrade", () => {
    it("should start each grade at its least points", () => {
      expect(getDojoGrade(0)).toBe("F");
      expect(getDojoGrade(199)).toBe("F");
      expect(getDojoGrade(200)).toBe("D");
      expect(getDojoGrade(1000)).toBe("S");
      expect(getDojoGrade(1400)).toBe("S");
    });
  });
}
