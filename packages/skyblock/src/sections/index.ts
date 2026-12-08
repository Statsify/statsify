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
import type { ApiSettings, ItemsResource } from "#types";
import type { APIData } from "@statsify/util";

type SectionNeed = "items";

export interface SectionInput {
  profile: APIData;
  member: APIData;
  items?: ItemsResource;
}

// A null section is one the player's API settings hide.
export interface MemberView {
  apiSettings: ApiSettings;
  accessories?: AccessoriesSection | null;
  skills?: SkillsSection | null;
  pets?: PetsSection;
  hotm?: HotmSection;
  dungeons?: DungeonsSection;
  slayers?: SlayersSection;
}

interface Section<K extends keyof MemberView> {
  needs: SectionNeed[];
  compute(input: SectionInput): Promise<MemberView[K]>;
}

export const SECTIONS: {
  [K in Exclude<keyof MemberView, "apiSettings">]: Section<K>;
} = {
  accessories: {
    needs: ["items"],
    compute: async ({ member, items }) => getAccessories(member, items!),
  },
  dungeons: { needs: [], compute: async ({ member }) => getDungeons(member) },
  hotm: { needs: [], compute: async ({ member }) => getHotm(member) },
  pets: {
    needs: ["items"],
    compute: async ({ member, items }) => getPets(member, items),
  },
  skills: {
    needs: [],
    compute: async ({ profile, member }) => getSkills(profile, member),
  },
  slayers: { needs: [], compute: async ({ member }) => getSlayers(member) },
};

export function getApiSettings(profile: APIData, member: APIData): ApiSettings {
  return {
    skills: member.player_data?.experience !== undefined,
    // With the inventory API off, inventory can still hold the sacks bag.
    inventory: member.inventory?.inv_contents !== undefined,
    personalVault: member.inventory?.personal_vault_contents !== undefined,
    collections: member.collection !== undefined,
    banking: profile.banking !== undefined,
  };
}
