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
import { getMuseum, type MuseumView } from "./museum.ts";
import { getMissingPets, getPets, type MissingPetsSection, type PetsSection } from "./pets.ts";
import { getRift, type RiftSection } from "./rift.ts";
import { getSkills, type SkillsSection } from "./skills.ts";
import { getSlayers, type SlayersSection } from "./slayers.ts";
import { getStats, type StatsSection } from "./stats.ts";
import { hasMarket } from "../profiles.ts";
import { toSkyBlockLevel } from "#leveling";
import type { ItemsResource, Level, PriceMap } from "#types";
import type { APIData } from "@statsify/util";
import type { NetworthSection } from "../networth/index.ts";

interface MemberInput {
  uuid: string;
  profile: APIData;
  member: APIData;
  ranked?: boolean;
}

interface NeedInputs {
  museum?: APIData;
  garden?: APIData | null;
  prices: PriceMap;
  items: ItemsResource;
  rawItems: APIData;
}

export type SectionNeed = keyof NeedInputs;

export interface SectionInput extends MemberInput, NeedInputs {}

export interface MemberView {
  accessories: AccessoriesSection | null;
  skills: SkillsSection | null;
  pets: PetsSection;
  missingPets: MissingPetsSection;
  hotm: HotmSection;
  dungeons: DungeonsSection;
  slayers: SlayersSection;
  level: Level;
  networth: NetworthSection;
  crimson: CrimsonSection | null;
  fishing: FishingSection | null;
  jacob: JacobSection | null;
  garden: GardenSection;
  chocolate: ChocolateSection | null;
  hotf: HotfSection | null;
  gear: GearSection | null;
  museum: MuseumView | null;
  experiments: ExperimentsSection | null;
  rift: RiftSection | null;
  misc: MiscSection;
  stats: StatsSection;
  collections: CollectionsSection | null;
  minions: MinionsSection;
  bestiary: BestiarySection;
  attributes: AttributesSection;
}

export interface Section<View, Need extends SectionNeed = SectionNeed> {
  needs: Need[];
  compute: (input: MemberInput & Pick<NeedInputs, Need>) => Promise<View>;
}

// Checks that a section reads only the needs it lists, since the rest may not be loaded.
export const defineSection = <View, Need extends SectionNeed = never>(
  section: Section<View, Need>
): Section<View> => section;

export const NETWORTH_SECTION = "networth";

export type SkyBlockSections = { [K in keyof MemberView]: Section<MemberView[K]> };

export const SECTIONS: Omit<SkyBlockSections, typeof NETWORTH_SECTION> = {
  accessories: defineSection({
    needs: ["prices", "items"],
    compute: async ({ profile, member, items, prices }) =>
      getAccessories(member, items, prices, hasMarket(profile)),
  }),
  attributes: defineSection({
    needs: [],
    compute: async ({ member }) => getAttributes(member),
  }),
  bestiary: defineSection({ needs: [], compute: async ({ member }) => getBestiary(member) }),
  chocolate: defineSection({
    needs: [],
    compute: async ({ member }) => getChocolate(member),
  }),
  collections: defineSection({
    needs: ["items"],
    compute: async ({ profile, member, items }) => getCollections(profile, member, items),
  }),
  crimson: defineSection({ needs: [], compute: async ({ member }) => getCrimson(member) }),
  dungeons: defineSection({ needs: [], compute: async ({ member }) => getDungeons(member) }),
  experiments: defineSection({ needs: [], compute: async ({ member }) => getExperiments(member) }),
  fishing: defineSection({ needs: [], compute: async ({ member }) => getFishing(member) }),
  garden: defineSection({
    needs: ["garden", "items"],
    compute: async ({ member, garden, items }) => getGarden(member, garden, items),
  }),
  gear: defineSection({ needs: [], compute: async ({ member }) => getGear(member) }),
  hotf: defineSection({ needs: [], compute: async ({ member }) => getHotf(member) }),
  hotm: defineSection({ needs: [], compute: async ({ member }) => getHotm(member) }),
  jacob: defineSection({
    needs: ["items"],
    compute: async ({ member, items }) => getJacob(member, items),
  }),
  level: defineSection({
    needs: [],
    compute: async ({ member }) => toSkyBlockLevel(member.leveling?.experience ?? 0),
  }),
  minions: defineSection({
    needs: ["items"],
    compute: async ({ profile, items }) => getMinions(profile, items),
  }),
  misc: defineSection({ needs: [], compute: async ({ member }) => getMisc(member) }),
  missingPets: defineSection({
    needs: ["prices", "items"],
    compute: async ({ profile, member, prices, items }) =>
      getMissingPets(member, prices, items, hasMarket(profile)),
  }),
  museum: defineSection({
    needs: ["items", "museum"],
    compute: async ({ items, museum }) => getMuseum(museum, items),
  }),
  pets: defineSection({
    needs: ["items"],
    compute: async ({ member, items }) => getPets(member, items),
  }),
  rift: defineSection({ needs: [], compute: async ({ member }) => getRift(member) }),
  skills: defineSection({
    needs: [],
    compute: async ({ profile, member, ranked }) => getSkills(profile, member, ranked),
  }),
  slayers: defineSection({ needs: [], compute: async ({ member }) => getSlayers(member) }),
  stats: defineSection({
    needs: ["items"],
    compute: async ({ profile, member, items }) => getStats(profile, member, items),
  }),
};

export type SkyBlockSection = keyof MemberView;

export const SKYBLOCK_SECTIONS: SkyBlockSection[] = [
  ...(Object.keys(SECTIONS) as (keyof typeof SECTIONS)[]),
  NETWORTH_SECTION,
];
