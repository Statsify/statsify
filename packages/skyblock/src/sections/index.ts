/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { getAccessories, type AccessoriesSection } from "./accessories.ts";
import { getAttributes, type AttributesSection } from "./attributes.ts";
import { getBestiary, type BestiarySection } from "./bestiary.ts";
import { getChocolate, type ChocolateSection } from "./chocolate.ts";
import { getCollections, type CollectionsSection } from "./collections.ts";
import { getCrimson, type CrimsonSection } from "./crimson.ts";
import { getDungeons, type DungeonsSection } from "./dungeons.ts";
import { getExperiments, type ExperimentsSection } from "./experiments.ts";
import { getFishing, type FishingSection } from "./fishing.ts";
import { getGarden, type GardenSection } from "./garden.ts";
import { getGear, type GearSection } from "./gear.ts";
import { getHotf, type HotfSection } from "./hotf.ts";
import { getHotm, type HotmSection } from "./hotm.ts";
import { getJacob, type JacobSection } from "./jacob.ts";
import { getMinions, type MinionsSection } from "./minions.ts";
import { getMisc, type MiscSection } from "./misc.ts";
import { getSkyBlockLevel, type SkyBlockLevelSection } from "./level.ts";
import { getMuseum, type MuseumView } from "./museum.ts";
import { getMissingPets, getPets, type MissingPetsSection, type PetsSection } from "./pets.ts";
import { getRift, type RiftSection } from "./rift.ts";
import { getSkills, type SkillsSection } from "./skills.ts";
import { getSlayers, type SlayersSection } from "./slayers.ts";
import { getStats, type StatsSection } from "./stats.ts";
import { hasMarket } from "../profiles.ts";
import type { ItemsResource, PriceMap } from "#types";
import type { APIData } from "@statsify/util";
import type { NetworthSection } from "../networth/index.ts";

export type SectionNeed = "museum" | "garden" | "prices" | "items";

export interface SectionInput {
  uuid: string;
  profile: APIData;
  member: APIData;
  museum?: APIData;
  garden?: APIData | null;
  prices?: PriceMap;
  items?: ItemsResource;
  rawItems?: APIData;
  ranked?: boolean;
}

// A null section is one the player's API settings hide or that they haven't started.
export interface MemberView {
  accessories?: AccessoriesSection | null;
  skills?: SkillsSection | null;
  pets?: PetsSection;
  missingPets?: MissingPetsSection;
  hotm?: HotmSection;
  dungeons?: DungeonsSection;
  slayers?: SlayersSection;
  networth?: NetworthSection;
  level?: SkyBlockLevelSection;
  crimson?: CrimsonSection | null;
  fishing?: FishingSection | null;
  jacob?: JacobSection | null;
  garden?: GardenSection;
  chocolate?: ChocolateSection | null;
  hotf?: HotfSection | null;
  gear?: GearSection | null;
  museum?: MuseumView | null;
  experiments?: ExperimentsSection | null;
  rift?: RiftSection | null;
  misc?: MiscSection;
  stats?: StatsSection;
  collections?: CollectionsSection | null;
  minions?: MinionsSection;
  bestiary?: BestiarySection;
  attributes?: AttributesSection;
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
  attributes: {
    needs: [],
    compute: async ({ member }) => getAttributes(member),
  },
  bestiary: { needs: [], compute: async ({ member }) => getBestiary(member) },
  chocolate: {
    needs: [],
    compute: async ({ member }) => getChocolate(member),
  },
  collections: {
    needs: ["items"],
    compute: async ({ profile, member, items }) => getCollections(profile, member, items!),
  },
  crimson: { needs: [], compute: async ({ member }) => getCrimson(member) },
  dungeons: { needs: [], compute: async ({ member }) => getDungeons(member) },
  experiments: { needs: [], compute: async ({ member }) => getExperiments(member) },
  fishing: { needs: [], compute: async ({ member }) => getFishing(member) },
  garden: {
    needs: ["garden", "items"],
    compute: async ({ member, garden, items }) => getGarden(member, garden, items!),
  },
  gear: { needs: [], compute: async ({ member }) => getGear(member) },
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
  minions: {
    needs: ["items"],
    compute: async ({ profile, items }) => getMinions(profile, items!),
  },
  misc: { needs: [], compute: async ({ member }) => getMisc(member) },
  missingPets: {
    needs: ["prices", "items"],
    compute: async ({ profile, member, prices, items }) =>
      getMissingPets(member, prices!, items!, hasMarket(profile)),
  },
  museum: {
    needs: ["items", "museum"],
    compute: async ({ items, museum }) => getMuseum(museum, items!),
  },
  pets: {
    needs: ["items"],
    compute: async ({ member, items }) => getPets(member, items!),
  },
  rift: { needs: [], compute: async ({ member }) => getRift(member) },
  skills: {
    needs: [],
    compute: async ({ profile, member, ranked }) => getSkills(profile, member, ranked),
  },
  slayers: { needs: [], compute: async ({ member }) => getSlayers(member) },
  stats: {
    needs: ["items"],
    compute: async ({ profile, member, items }) => getStats(profile, member, items!),
  },
};

export type SkyBlockSection = keyof MemberView;

export const SKYBLOCK_SECTIONS: SkyBlockSection[] = [
  ...(Object.keys(SECTIONS) as (keyof typeof SECTIONS)[]),
  NETWORTH_SECTION,
];
