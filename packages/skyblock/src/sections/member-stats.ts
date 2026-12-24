/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AVERAGED, SKILLS, type Skill, getSkillXp } from "./skills.ts";
import { type KuudraTier, type Level, SLAYER_BOSSES } from "#types";
import { BESTIARY, COLLECTIONS } from "#data";
import { DUNGEON_CLASSES, type DungeonFloor, type DungeonsSection } from "./dungeons.ts";
import { POWDERS } from "./hotm.ts";
import { add } from "@statsify/math";
import { isMember, toProfileSummary } from "../profiles.ts";
import { readBag } from "./accessories.ts";
import type { MemberView, SectionInput, SkyBlockSection } from "./index.ts";
import type { NetworthTotals } from "../networth/index.ts";
import type { APIData } from "@statsify/util";
import type { SkyBlockBoards } from "@statsify/schemas";

export const MEMBER_STATS_SECTIONS: SkyBlockSection[] = [
  "bestiary",
  "chocolate",
  "crimson",
  "dungeons",
  "fishing",
  "hotm",
  "pets",
  "skills",
  "slayers",
];

const KUUDRA_STATS = {
  none: "kuudraBasic",
  hot: "kuudraHot",
  burning: "kuudraBurning",
  fiery: "kuudraFiery",
  infernal: "kuudraInfernal",
} as const satisfies Record<KuudraTier, string>;

// The skills section's Social XP is the co-op's total.
type LeveledSkill = Exclude<Skill, "social">;
const LEVELED_SKILLS = SKILLS.filter((skill): skill is LeveledSkill => skill !== "social");

const getFloorBoards = ({ completions, fastestSPlus = 0 }: DungeonFloor) => ({
  completions,
  fastestSPlus,
});

function getAllFloorBoards({ normal, master }: DungeonsSection["floors"]) {
  const [entrance, floor1, floor2, floor3, floor4, floor5, floor6, floor7] =
    normal.map(getFloorBoards);
  const [master1, master2, master3, master4, master5, master6, master7] =
    master.map(getFloorBoards);

  return {
    entrance,
    floor1,
    floor2,
    floor3,
    floor4,
    floor5,
    floor6,
    floor7,
    master1,
    master2,
    master3,
    master4,
    master5,
    master6,
    master7,
  };
}

// Hypixel's personal_bests only count contests claimed after buying Anita's perk.
function getContestBests(contests: APIData = {}) {
  const bests: Record<string, number> = {};

  for (const [key, { collected }] of Object.entries<APIData>(contests)) {
    // A key is the year, the date and the crop, like 524:9_24:INK_SACK:3.
    const crop = key.split(":").slice(2).join(":");
    bests[crop] = Math.max(bests[crop] ?? 0, collected);
  }

  return bests;
}

const getCropBoards = (bests: Record<string, number>) => ({
  cactus: bests.CACTUS ?? 0,
  carrot: bests.CARROT_ITEM ?? 0,
  cocoaBeans: bests["INK_SACK:3"] ?? 0,
  melon: bests.MELON ?? 0,
  moonflower: bests.MOONFLOWER ?? 0,
  mushroom: bests.MUSHROOM_COLLECTION ?? 0,
  netherWart: bests.NETHER_STALK ?? 0,
  potato: bests.POTATO_ITEM ?? 0,
  pumpkin: bests.PUMPKIN ?? 0,
  sugarCane: bests.SUGAR_CANE ?? 0,
  sunflower: bests.DOUBLE_PLANT ?? 0,
  wheat: bests.WHEAT ?? 0,
  wildRose: bests.WILD_ROSE ?? 0,
});

export const getCollectionBoards = (collections: { items: { id: string; name: string }[] }[]) =>
  collections.flatMap(({ items }) =>
    items.map(({ id, name }) => ({ key: id.replace(":", "-"), id, name }))
  );

const toSlug = (text: string) =>
  text
    .toLowerCase()
    .replaceAll(/[^\da-z]+/g, "_")
    .replaceAll(/^_|_$/g, "");

// Two bestiary pages can share a family name.
export const getBestiaryBoards = (bestiary: {
  pages: { name: string; families: { name: string }[] }[];
}) =>
  bestiary.pages.flatMap((page) =>
    page.families.map((family) => ({
      key: `${toSlug(page.name)}_${toSlug(family.name)}`,
      name: `${family.name} (${page.name})`,
    }))
  );

const COLLECTION_BOARDS = getCollectionBoards(COLLECTIONS);
const BESTIARY_BOARDS = getBestiaryBoards(BESTIARY);

// 13 bits hold hundredths of an average up to 60, and 40 bits the XP.
const XP_SPAN = 2 ** 40;

const getSkillAverageOrder = (average: number, xp: number) =>
  Math.round(average * 100) * XP_SPAN + Math.min(Math.floor(xp), XP_SPAN - 1);

const getCappedLevel = ({ level, maxLevel }: Level) => Math.min(level, maxLevel);

export function toMemberStats(
  { uuid, profile, member, items }: Pick<SectionInput, "uuid" | "profile" | "member" | "items">,
  view: MemberView,
  networth: NetworthTotals
): Partial<SkyBlockBoards> {
  const { bestiary, chocolate, crimson, dungeons, fishing, hotm, pets, skills, slayers } = view;
  const summary = toProfileSummary(profile, uuid);
  const stats: Partial<SkyBlockBoards> = {
    xp: summary.xp,
    level: summary.level,
    fairySouls: summary.fairySouls,
  };

  if (!networth.noInventory) {
    const members = Object.keys(profile.members).filter((other) => isMember(profile, other)).length;
    const othersBank = networth.bank - networth.bank / members;
    stats.networth = Math.floor(networth.total - othersBank);
    stats.nonCosmeticNetworth = Math.floor(networth.nonCosmetic - othersBank);
    stats.unsoulboundNetworth = Math.floor(networth.unsoulbound - othersBank);
  }

  if (skills) {
    const averagedXp = add(...AVERAGED.map((skill) => skills.skills[skill].xp));
    stats.skillAverage = skills.average;
    stats.skillAverageOrder = getSkillAverageOrder(skills.average, averagedXp);

    for (const skill of LEVELED_SKILLS) {
      stats[`${skill}Xp`] = Math.floor(skills.skills[skill].xp);
      stats[`${skill}Level`] = skills.skills[skill].level;
    }

    stats.socialXp = Math.floor(getSkillXp(member, "social"));
  }

  if (dungeons) {
    stats.catacombsXp = Math.floor(dungeons.catacombs.xp);
    stats.catacombsLevel = getCappedLevel(dungeons.catacombs);

    for (const name of DUNGEON_CLASSES) {
      stats[`${name}Xp`] = Math.floor(dungeons.classes[name].xp);
      stats[`${name}Level`] = getCappedLevel(dungeons.classes[name]);
    }

    stats.secrets = dungeons.secrets;
    stats.floors = getAllFloorBoards(dungeons.floors);
  }

  if (slayers) {
    stats.slayerXp = slayers.xp;

    for (const boss of SLAYER_BOSSES) {
      stats[`${boss}Xp`] = slayers.bosses[boss].level.xp;
      stats[`${boss}Level`] = slayers.bosses[boss].level.level;
    }
  }

  if (crimson) {
    for (const { tier, completions } of crimson.kuudra) stats[KUUDRA_STATS[tier]] = completions;

    stats.magesReputation = crimson.reputation.mages;
    stats.barbariansReputation = crimson.reputation.barbarians;
  }

  if (hotm) {
    stats.hotmXp = Math.floor(hotm.level.xp);
    stats.hotmLevel = hotm.level.level;

    for (const powder of POWDERS) {
      stats[`${powder}Powder`] = hotm.powder[powder].total;
    }
  }

  stats.accessoryPower = readBag(member, items!)?.accessoryPower ?? 0;

  if (pets) stats.petScore = pets.score;
  if (fishing) stats.trophyFish = fishing.trophyFishCaught;
  if (chocolate) stats.chocolate = chocolate.total;

  stats.crops = getCropBoards(getContestBests(member.jacobs_contest?.contests));
  stats.collections = {};

  for (const { key, id } of COLLECTION_BOARDS) {
    stats.collections[key] = member.collection?.[id] ?? 0;
  }

  if (bestiary) {
    // The section lists its families in the same order as BESTIARY_BOARDS.
    const families = bestiary.pages.flatMap((page) => page.families);
    stats.bestiary = {};

    for (const [index, { key }] of BESTIARY_BOARDS.entries()) {
      stats.bestiary[key] = families[index].kills;
    }
  }

  return stats;
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getContestBests", () => {
    it("should keep each crop's most collected", () => {
      expect(
        getContestBests({
          "523:2_11:WHEAT": { collected: 700 },
          "524:9_24:WHEAT": { collected: 300 },
          "524:9_24:INK_SACK:3": { collected: 500 },
        })
      ).toEqual({ WHEAT: 700, "INK_SACK:3": 500 });
    });
  });

  suite("getSkillAverageOrder", () => {
    it("should rank by the shown average first", () => {
      expect(getSkillAverageOrder(55.7, 0)).toBeGreaterThan(getSkillAverageOrder(55.69, 1e11));
      expect(getSkillAverageOrder(55.704, 2)).toBeGreaterThan(getSkillAverageOrder(55.696, 1));
    });

    it("should cap the XP so the score stays an exact integer", () => {
      expect(getSkillAverageOrder(55.7, 1e13)).toBe(getSkillAverageOrder(55.7, 2 ** 40));
      expect(Number.isSafeInteger(getSkillAverageOrder(60, 1e13))).toBe(true);
    });
  });
}
