/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { getAccessories, type AccessoriesSection } from "./accessories.ts";
import { getChocolate, type ChocolateSection } from "./chocolate.ts";
import { getCrimson, type CrimsonSection } from "./crimson.ts";
import { getDungeons, type DungeonsSection } from "./dungeons.ts";
import { getFishing, type FishingSection } from "./fishing.ts";
import { getHotf, type HotfSection } from "./hotf.ts";
import { getHotm, type HotmSection } from "./hotm.ts";
import { getJacob, type JacobSection } from "./jacob.ts";
import { getSkyBlockLevel, type SkyBlockLevelSection } from "./level.ts";
import { getPets, type PetsSection } from "./pets.ts";
import { getSkills, type SkillsSection } from "./skills.ts";
import { getSlayers, type SlayersSection } from "./slayers.ts";
import { hasMarket } from "../profiles.ts";
import type { ItemsResource, PriceMap } from "#types";
import type { APIData } from "@statsify/util";
import type { NetworthSection } from "../networth/index.ts";

export type SectionNeed = "museum" | "prices" | "items";

export interface SectionInput {
  uuid: string;
  profile: APIData;
  member: APIData;
  museum?: APIData;
  prices?: PriceMap;
  items?: ItemsResource;
  rawItems?: APIData;
}

// A null section is one the player's API settings hide or that they haven't started.
export interface MemberView {
  accessories?: AccessoriesSection | null;
  skills?: SkillsSection | null;
  pets?: PetsSection;
  hotm?: HotmSection;
  dungeons?: DungeonsSection;
  slayers?: SlayersSection;
  networth?: NetworthSection;
  level?: SkyBlockLevelSection;
  crimson?: CrimsonSection | null;
  fishing?: FishingSection | null;
  jacob?: JacobSection | null;
  chocolate?: ChocolateSection | null;
  hotf?: HotfSection | null;
}

export interface Section<K extends keyof MemberView> {
  needs: SectionNeed[];
  compute(input: SectionInput): Promise<MemberView[K]>;
}

export const NETWORTH_SECTION = "networth";

export const SECTIONS: {
  [K in Exclude<keyof MemberView, typeof NETWORTH_SECTION>]: Section<K>;
} = {
  accessories: {
    needs: ["prices", "items"],
    compute: async ({ profile, member, items, prices }) =>
      getAccessories(member, items!, prices!, hasMarket(profile)),
  },
  chocolate: {
    needs: [],
    compute: async ({ member }) => getChocolate(member),
  },
  crimson: { needs: [], compute: async ({ member }) => getCrimson(member) },
  dungeons: { needs: [], compute: async ({ member }) => getDungeons(member) },
  fishing: { needs: [], compute: async ({ member }) => getFishing(member) },
  hotf: { needs: [], compute: async ({ member }) => getHotf(member) },
  hotm: { needs: [], compute: async ({ member }) => getHotm(member) },
  jacob: {
    needs: ["items"],
    compute: async ({ member, items }) => getJacob(member, items!),
  },
  level: {
    needs: ["prices", "items"],
    compute: async ({ profile, member, items, prices }) =>
      getSkyBlockLevel(member, items!, prices!, hasMarket(profile)),
  },
  pets: {
    needs: ["items"],
    compute: async ({ member, items }) => getPets(member, items!),
  },
  skills: {
    needs: [],
    compute: async ({ profile, member }) => getSkills(profile, member),
  },
  slayers: { needs: [], compute: async ({ member }) => getSlayers(member) },
};

export type SkyBlockSection = keyof MemberView;

export const SKYBLOCK_SECTIONS: SkyBlockSection[] = [
  ...(Object.keys(SECTIONS) as (keyof typeof SECTIONS)[]),
  NETWORTH_SECTION,
];
