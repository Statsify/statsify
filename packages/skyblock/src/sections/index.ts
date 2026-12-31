/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { getAccessories, type AccessoriesSection } from "./accessories.ts";
import { getDungeons, type DungeonsSection } from "./dungeons.ts";
import { getHotm, type HotmSection } from "./hotm.ts";
import { getPets, type PetsSection } from "./pets.ts";
import { getSkills, type SkillsSection } from "./skills.ts";
import { getSlayers, type SlayersSection } from "./slayers.ts";
import { toSkyBlockLevel } from "#leveling";
import type { ItemsResource, Level } from "#types";
import type { APIData } from "@statsify/util";

interface MemberInput {
  profile: APIData;
  member: APIData;
}

interface NeedInputs {
  items: ItemsResource;
}

type SectionNeed = keyof NeedInputs;

export interface SectionInput extends MemberInput, NeedInputs {}

export interface MemberView {
  accessories: AccessoriesSection | null;
  skills: SkillsSection | null;
  pets: PetsSection;
  hotm: HotmSection;
  dungeons: DungeonsSection;
  slayers: SlayersSection;
  level: Level;
}

interface Section<View, Need extends SectionNeed = SectionNeed> {
  needs: Need[];
  compute: (input: MemberInput & Pick<NeedInputs, Need>) => Promise<View>;
}

// Checks that a section reads only the needs it lists, since the rest may not be loaded.
const defineSection = <View, Need extends SectionNeed = never>(
  section: Section<View, Need>
): Section<View> => section;

export const SECTIONS: { [K in keyof MemberView]: Section<MemberView[K]> } = {
  accessories: defineSection({
    needs: ["items"],
    compute: async ({ member, items }) => getAccessories(member, items),
  }),
  dungeons: defineSection({ needs: [], compute: async ({ member }) => getDungeons(member) }),
  hotm: defineSection({ needs: [], compute: async ({ member }) => getHotm(member) }),
  level: defineSection({
    needs: [],
    compute: async ({ member }) => toSkyBlockLevel(member.leveling?.experience ?? 0),
  }),
  pets: defineSection({
    needs: ["items"],
    compute: async ({ member, items }) => getPets(member, items),
  }),
  skills: defineSection({
    needs: [],
    compute: async ({ profile, member }) => getSkills(profile, member),
  }),
  slayers: defineSection({ needs: [], compute: async ({ member }) => getSlayers(member) }),
};
