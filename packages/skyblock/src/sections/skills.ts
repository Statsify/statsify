/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { LEVELING } from "#data";
import { add } from "@statsify/math";
import { getFractionalLevel, getLevel } from "#leveling";
import { getCoopMembers } from "../profiles.ts";
import { toRecord, type Level } from "#types";
import type { APIData } from "@statsify/util";

export const SKILLS = [
  "farming",
  "mining",
  "combat",
  "foraging",
  "fishing",
  "enchanting",
  "alchemy",
  "taming",
  "carpentry",
  "hunting",
  "runecrafting",
  "social",
] as const;

export type Skill = (typeof SKILLS)[number];

export interface SkillsSection {
  average: number;
  skills: Record<Skill, Level>;
}

const COSMETIC_SKILLS: Skill[] = ["runecrafting", "social"];
export const AVERAGED = SKILLS.filter((skill) => !COSMETIC_SKILLS.includes(skill));
const FORAGING_COLLECTION_UNLOCKS = 3;

const UNRANKED_RUNECRAFTING_CAP = 3;

export const getSkillXp = (member: APIData, skill: Skill): number =>
  member.player_data?.experience?.[`SKILL_${skill.toUpperCase()}`] ?? 0;

function getXpTable(skill: Skill) {
  if (skill === "runecrafting") return LEVELING.runecrafting_xp;
  if (skill === "social") return LEVELING.social;
  return LEVELING.leveling_xp;
}

function getForagingUnlocks(member: APIData) {
  const data = member.player_data;
  const extra = data?.experience?.SKILL_FORAGING_extra_level_cap ?? 0;
  const agatha = Number(data?.perks?.agatha_power ?? 0);
  const miria = Number(data?.perks?.miria_power ?? 0);

  let unlocks = Math.min(extra, FORAGING_COLLECTION_UNLOCKS);

  if (agatha >= 4) unlocks += 2;
  if (miria >= 4) unlocks++;
  if (miria >= 5) unlocks++;

  return unlocks;
}

function getLevelCap(skill: Skill, member: APIData, ranked: boolean) {
  if (skill === "runecrafting" && !ranked) return UNRANKED_RUNECRAFTING_CAP;

  const cap = LEVELING.leveling_caps[skill];
  const max = LEVELING.max_levels[skill];

  if (skill === "farming") {
    const perk = member.jacobs_contest?.perks?.farming_level_cap ?? 0;
    return Math.min(cap + perk, max);
  }

  if (skill === "taming") {
    const sacrificed = member.pets_data?.pet_care?.pet_types_sacrificed ?? [];
    return Math.min(cap + sacrificed.length, max);
  }

  if (skill === "foraging") return Math.min(cap + getForagingUnlocks(member), max);

  return cap;
}

export function getSkills(profile: APIData, member: APIData, ranked = true): SkillsSection | null {
  if (!member.player_data?.experience) return null;

  // Hypixel stores Social XP per member, and the skill is their sum.
  const accepted = getCoopMembers(profile);

  const skills = toRecord(SKILLS, (skill) => {
    const xp =
      skill === "social"
        ? add(...accepted.map((other) => getSkillXp(other, skill)))
        : getSkillXp(member, skill);
    return getLevel(xp, getXpTable(skill), getLevelCap(skill, member, ranked));
  });

  const average =
    add(...AVERAGED.map((skill) => getFractionalLevel(skills[skill]))) / AVERAGED.length;

  return { average, skills };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  const getUnlocks = (agatha_power: number, miria_power: number, extra = 0) =>
    getForagingUnlocks({
      player_data: {
        experience: { SKILL_FORAGING_extra_level_cap: extra },
        perks: { agatha_power, miria_power },
      },
    });

  suite("getForagingUnlocks", () => {
    it("should add two levels at Agatha's IV and one each at Miria's IV and V", () => {
      expect(getUnlocks(3, 3)).toBe(0);
      expect(getUnlocks(4, 3)).toBe(2);
      expect(getUnlocks(3, 4)).toBe(1);
      expect(getUnlocks(3, 5)).toBe(2);
    });

    it("should count at most three collection unlocks", () => {
      expect(getUnlocks(0, 0, 2)).toBe(2);
      expect(getUnlocks(4, 5, 4)).toBe(7);
    });
  });
}
